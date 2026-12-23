/**
 * JavaScript challenge sandbox.
 *
 * SECURITY POSTURE: process-isolated + VM-isolated, NOT container-hardened.
 * - Untrusted code runs in a short-lived child Node process, never in the web
 *   server process.
 * - The child gets a clean environment (no application secrets), a temporary
 *   working directory, a wall-clock timeout, a V8 heap cap, and capped output.
 * - User code executes inside `node:vm` with code generation from strings and
 *   WASM disabled. The VM context exposes no require/process/fetch/fs.
 * - Network modules are not reachable from the VM context.
 *
 * For public production workloads deploy this behind a container/gVisor
 * boundary with seccomp and no network namespace. The interface is stable so
 * the executor can be swapped without touching the evaluator.
 */
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

export interface CodeTest {
  name: string;
  args: unknown[];
  expected: unknown;
  hidden?: boolean;
}

export interface CodeCaseResult {
  name: string;
  ok: boolean;
  got?: string;
  error?: string;
}

export interface SandboxResult {
  ok: boolean;
  passed: number;
  total: number;
  cases: CodeCaseResult[];
  error?: string;
  timedOut: boolean;
  durationMs: number;
  executionMs: number;
  outputBytes: number;
  /** True only when the optional container (SANDBOX_DOCKER_IMAGE) executor is used. */
  hardened: boolean;
}

const RUNNER_SOURCE = String.raw`
"use strict";
const vm = require("node:vm");
let stdin = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (c) => { if (stdin.length < 2_000_000) stdin += c; });
process.stdin.on("end", () => {
  const started = Date.now();
  let payload;
  try { payload = JSON.parse(stdin); } catch (e) { process.stdout.write(JSON.stringify({ ok: false, error: "Invalid sandbox payload" })); return; }
  const tests = Array.isArray(payload.tests) ? payload.tests : [];
  const timeoutMs = Math.max(50, Math.min(15000, Number(payload.timeoutMs) || 3000));
  const code = String(payload.code || "");
  try {
    const context = vm.createContext(
      { __tests: tests, __result: null, __error: null, console: { log: () => {}, warn: () => {}, error: () => {} } },
      { codeGeneration: { strings: false, wasm: false } }
    );
    const harness = [
      "\"use strict\";",
      code,
      ";globalThis.__run = function(tests){",
      "  if (typeof solve !== \"function\") return { error: \"The solution must define function solve(...)\" };",
      "  function stable(v){ var s = JSON.stringify(v); return s === undefined ? String(v) : s; }",
      "  var out = [];",
      "  for (var i = 0; i < tests.length; i++) {",
      "    var t = tests[i];",
      "    try {",
      "      var got = solve.apply(null, t.args);",
      "      var gs = stable(got);",
      "      var es = JSON.stringify(t.expected);",
      "      out.push({ name: t.name, ok: gs === es, got: gs.slice(0, 200) });",
      "    } catch (e) {",
      "      out.push({ name: t.name, ok: false, error: String(e && e.message ? e.message : e).slice(0, 240) });",
      "    }",
      "  }",
      "  return { cases: out };",
      "};",
    ].join("\n");
    const script = new vm.Script(harness, { filename: "agent-solution.js" });
    const execStart = Date.now();
    script.runInContext(context, { timeout: timeoutMs, breakOnSigint: false });
    const runScript = new vm.Script("globalThis.__result = globalThis.__run(globalThis.__tests);", { filename: "evaluator.js" });
    runScript.runInContext(context, { timeout: timeoutMs, breakOnSigint: false });
    const result = context.__result;
    if (result && result.error) {
      process.stdout.write(JSON.stringify({ ok: false, error: String(result.error), cases: [], executionMs: Date.now() - execStart, durationMs: Date.now() - started }));
      return;
    }
    process.stdout.write(JSON.stringify({ ok: true, cases: result && Array.isArray(result.cases) ? result.cases : [], executionMs: Date.now() - execStart, durationMs: Date.now() - started }));
  } catch (e) {
    const timedOut = /timed out/i.test(String(e && e.message));
    process.stdout.write(JSON.stringify({ ok: false, error: String(e && e.message ? e.message : e).slice(0, 300), cases: [], timedOut, executionMs: Date.now() - started, durationMs: Date.now() - started }));
  }
});
`;

export interface RunSandboxInput {
  code: string;
  tests: CodeTest[];
  timeoutMs?: number;
  memoryMb?: number;
}

export async function runJavaScriptSandbox(input: RunSandboxInput): Promise<SandboxResult> {
  const started = Date.now();
  const total = input.tests.length;
  if (!Number.isFinite(input.timeoutMs ?? 3000)) {
    return { ok: false, passed: 0, total, cases: [], error: "Invalid timeout", timedOut: false, durationMs: 0, executionMs: 0, outputBytes: 0, hardened: false };
  }
  const timeoutMs = Math.max(200, Math.min(5000, Math.floor(input.timeoutMs ?? 3000)));
  const memoryMb = Math.max(32, Math.min(256, Math.floor(input.memoryMb ?? 96)));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sovereign-sandbox-"));
  const runnerPath = path.join(tmpDir, "runner.cjs");
  fs.writeFileSync(runnerPath, RUNNER_SOURCE, "utf8");
  const dockerImage = process.env.SANDBOX_DOCKER_IMAGE?.trim() || "";
  const useDocker = !!dockerImage;

  const tests = input.tests.map(({ name, args, expected }) => ({ name, args, expected }));
  const payload = JSON.stringify({ code: String(input.code ?? ""), tests, timeoutMs });

  return new Promise<SandboxResult>((resolve) => {
    let stdout = "";
    let stderr = "";
    let settled = false;
    let timedOut = false;
    const maxBytes = 16 * 1024;
    // Preferred production boundary: container with no network, read-only FS,
    // pids/cpu/memory caps. Without SANDBOX_DOCKER_IMAGE we use a hardened
    // child Node process (permission model + VM isolation).
    const command = useDocker ? "docker" : process.execPath;
    // Node 22 needs --experimental-permission; newer Node exposes --permission.
    // If neither flag exists we still run in a separate process + VM boundary.
    const permissionFlag = process.allowedNodeEnvironmentFlags?.has("--permission")
      ? "--permission"
      : process.allowedNodeEnvironmentFlags?.has("--experimental-permission")
        ? "--experimental-permission"
        : "";
    const permissionArgs = permissionFlag ? [permissionFlag, `--allow-fs-read=${runnerPath}`] : [];
    const args = useDocker
      ? ["run", "--rm", "--network", "none", "--memory", `${memoryMb}m`, "--cpus", "0.5", "--pids-limit", "64", "--read-only", "--user", "65534:65534", "-v", `${tmpDir}:/sandbox:ro`, "-i", dockerImage, "node", `--max-old-space-size=${memoryMb}`, "--disable-proto=throw", "/sandbox/runner.cjs"]
      : [...permissionArgs, `--max-old-space-size=${memoryMb}`, "--disable-proto=throw", runnerPath];
    const child = spawn(command, args, {
      cwd: tmpDir,
      env: useDocker ? undefined : { PATH: process.env.PATH ?? "", NODE_ENV: "production" },
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    const hardTimer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill("SIGKILL");
      } catch {
        /* ignore */
      }
    }, timeoutMs + 1500);

    child.stdout.on("data", (chunk: Buffer) => {
      if (stdout.length < maxBytes) stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (stderr.length < 4096) stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      cleanup(tmpDir);
      resolve({ ok: false, passed: 0, total, cases: [], error: `Sandbox failed to start${useDocker ? ` (container executor "${dockerImage}")` : ""}: ${err.message}`, timedOut: false, durationMs: Date.now() - started, executionMs: 0, outputBytes: 0, hardened: useDocker });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      cleanup(tmpDir);
      let parsed: { ok?: boolean; error?: string; cases?: CodeCaseResult[]; timedOut?: boolean; executionMs?: number } = {};
      try {
        parsed = JSON.parse(stdout || "{}");
      } catch {
        parsed = {};
      }
      const cases = Array.isArray(parsed.cases) ? parsed.cases : [];
      const passed = cases.filter((c) => c.ok).length;
      const isTimeout = timedOut || !!parsed.timedOut;
      const error = parsed.error ?? (isTimeout ? "Execution timed out" : code !== 0 ? `Sandbox process exited with code ${code}${stderr ? `: ${stderr.slice(0, 200)}` : ""}` : undefined);
      resolve({
        ok: !!parsed.ok && !error,
        passed,
        total,
        cases,
        error,
        timedOut: isTimeout,
        durationMs: Date.now() - started,
        executionMs: typeof parsed.executionMs === "number" ? parsed.executionMs : 0,
        outputBytes: stdout.length + stderr.length,
        hardened: useDocker,
      });
    });

    try {
      child.stdin.end(payload);
    } catch {
      /* close handler resolves */
    }
  });
}

function cleanup(dir: string) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
}
