"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Send, Trash2, User } from "lucide-react";
import { Badge, MicroLabel } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { capById } from "@/lib/catalog";
import { cn, uid } from "@/lib/utils";
import type { Agent } from "@/lib/types";

/* ── test playground ──────────────────────────────────────
   Chat-style console for smoke-testing an agent. Responses
   are SIMULATED client-side (clearly labeled) — no runtime
   calls leave the browser. */

interface ChatMessage {
  id: string;
  role: "user" | "agent";
  text: string;
  at: number;
}

const RESPONSE_DELAY_MS = 600;

export function Playground({
  agent,
  seed,
  onSeedApplied,
}: {
  agent: Agent;
  seed?: { text: string; seq: number };
  onSeedApplied?: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);

  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const rotation = useRef(0);

  /* apply a template staged from the prompt library — render-phase state
     adjustment (React docs pattern) so no effect is needed */
  const [appliedSeq, setAppliedSeq] = useState(0);
  if (seed && seed.seq !== appliedSeq) {
    setAppliedSeq(seed.seq);
    if (seed.text) setInput(seed.text);
  }

  /* focus the composer after a template lands */
  useEffect(() => {
    if (appliedSeq > 0) {
      inputRef.current?.focus();
      onSeedApplied?.();
    }
  }, [appliedSeq, onSeedApplied]);

  /* keep the newest message in view */
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, thinking]);

  /* clear any in-flight simulated response on unmount */
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const runtimeLabel =
    agent.runtime.provider === "unbound" || agent.runtime.model === "—"
      ? "identity only · simulated locally"
      : `${agent.runtime.provider} · ${agent.runtime.model}`;

  const capName = (n: number): string => {
    if (agent.capabilities.length === 0) return "core reasoning";
    const id = agent.capabilities[((n % agent.capabilities.length) + agent.capabilities.length) % agent.capabilities.length];
    return capById(id)?.label ?? id;
  };

  /* five rotating canned responses that reference the agent's declared capabilities */
  const cannedResponse = (userText: string): string => {
    const topic = userText.trim().length > 44 ? `${userText.trim().slice(0, 41)}…` : userText.trim();
    const responses = [
      `Parsed “${topic}”. Engaging ${capName(0)} — I would split this into three verifiable steps before committing anything to my memory core.`,
      `Running ${capName(1 % Math.max(1, agent.capabilities.length))} routines. Given my current binding (${runtimeLabel}), the safe path is to simulate the outcome first, then execute.`,
      `Noted, operator. My ${capName(2 % Math.max(1, agent.capabilities.length))} module suggests comparing two approaches — ask me to score them against reliability and cost.`,
      `I can take that with ${capName(agent.capabilities.length - 1)} active. If the task exceeds my execution limits I escalate back to you rather than improvise.`,
      `Acknowledged. This is a simulated response — in production I stream progress, verify each step, and append the outcome to my provenance chain.`,
    ];
    return responses[rotation.current++ % responses.length];
  };

  const send = () => {
    const text = input.trim();
    if (!text || thinking) return;
    setMessages((m) => [...m, { id: uid("pg-u-"), role: "user", text, at: Date.now() }]);
    setInput("");
    setThinking(true);
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setMessages((m) => [...m, { id: uid("pg-a-"), role: "agent", text: cannedResponse(text), at: Date.now() }]);
      setThinking(false);
    }, RESPONSE_DELAY_MS);
  };

  const clear = () => {
    clearTimeout(timerRef.current);
    setMessages([]);
    setThinking(false);
  };

  return (
    <Panel className="flex flex-col p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <MicroLabel className="text-accent">test console · {agent.name}</MicroLabel>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-faint">{runtimeLabel}</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone="gold" dot>
            simulated runtime
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            icon={<Trash2 className="size-3.5" />}
            onClick={clear}
            disabled={messages.length === 0 && !thinking}
          >
            Clear
          </Button>
        </div>
      </div>

      {/* message log */}
      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label={`Simulated conversation with ${agent.name}`}
        className="mt-4 h-[360px] space-y-3 overflow-y-auto rounded-xl border border-line bg-obsidian/50 p-4"
      >
        {messages.length === 0 && !thinking ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <Bot className="size-8 text-faint" />
            <p className="mt-3 text-sm font-medium text-ink">Send a message to test {agent.name}</p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-faint">
              Responses are generated locally to exercise the console — no runtime calls leave your browser.
            </p>
          </div>
        ) : (
          messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex items-start justify-end gap-2.5">
                <div className="max-w-[80%] rounded-xl rounded-br-sm border border-accent/35 bg-accent/15 px-3.5 py-2.5">
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">{m.text}</p>
                </div>
                <span
                  className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-accent/40 bg-accent/10 text-accent"
                  aria-hidden="true"
                >
                  <User className="size-3.5" />
                </span>
                <span className="sr-only">You said: </span>
              </div>
            ) : (
              <div key={m.id} className="flex items-start gap-2.5">
                <span
                  className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-line bg-raised/60 text-violet"
                  aria-hidden="true"
                >
                  <Bot className="size-3.5" />
                </span>
                <div className="max-w-[80%] rounded-xl rounded-bl-sm border border-line bg-raised/60 px-3.5 py-2.5">
                  <span className="sr-only">{agent.name} replied: </span>
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-ink">{m.text}</p>
                </div>
              </div>
            )
          )
        )}
        {thinking && (
          <div className="flex items-center gap-2.5" aria-label={`${agent.name} is thinking`}>
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-line bg-raised/60 text-violet" aria-hidden="true">
              <Bot className="size-3.5" />
            </span>
            <div className="flex items-center gap-1.5 rounded-xl rounded-bl-sm border border-line bg-raised/60 px-3.5 py-3">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="size-1.5 animate-pulse rounded-full bg-violet"
                  style={{ animationDelay: `${i * 160}ms` }}
                />
              ))}
              <span className="ml-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-faint">thinking</span>
            </div>
          </div>
        )}
      </div>

      {/* composer */}
      <div className="mt-4 flex items-end gap-2.5">
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={2}
          aria-label={`Message to ${agent.name}`}
          placeholder={`Test ${agent.name} — ask anything…`}
          className="min-h-[58px] w-full resize-y rounded-xl border border-line bg-obsidian/70 px-4 py-3 text-sm leading-relaxed text-ink placeholder:text-faint transition-colors focus:border-accent/50 focus:outline-none focus:ring-2 focus:ring-accent/20"
        />
        <Button
          variant="primary"
          onClick={send}
          disabled={!input.trim() || thinking}
          icon={<Send className="size-4" />}
          aria-label="Send message"
          className={cn("touch-target shrink-0")}
        >
          Send
        </Button>
      </div>
      <p className="mt-2.5 text-[11px] leading-relaxed text-faint">
        Enter to send · Shift+Enter for a new line · replies are simulated for console testing only.
      </p>
    </Panel>
  );
}
