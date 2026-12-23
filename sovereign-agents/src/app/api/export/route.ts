import { db, getActivity, getLicenses } from "@/lib/db";
import { jsonProblem } from "@/lib/security";
import { getSession, requireAdmin } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const esc = (v: unknown) => {
    let s = typeof v === "object" && v !== null ? JSON.stringify(v) : String(v ?? "");
    // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) and strip CR.
    s = s.replace(/\r/g, "");
    if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [headers.join(","), ...rows.map((r) => headers.map((h) => esc(r[h])).join(","))].join("\n");
}

/** CSV export for activity, audit/moderation (admin) and license/earnings reports. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") ?? "activity";

  if (type === "audit" || type === "moderation") {
    const gate = requireAdmin(req);
    if (!gate.ok) return gate.response;
  } else if (type === "earnings") {
    const session = getSession(req);
    if (!session) return jsonProblem(401, "Wallet required", "Connect a wallet to export earnings");
  }

  let rows: Record<string, unknown>[];
  let filename: string;

  if (type === "activity") {
    rows = getActivity(500).map((a) => ({
      id: a.id,
      at: a.at,
      type: a.type,
      actor: a.actor,
      agentId: a.agentId ?? "",
      amountEth: a.amountEth ?? "",
      txHash: a.txHash ?? "",
      detail: a.detail ?? "",
    }));
    filename = "sovereign-activity.csv";
  } else if (type === "audit") {
    rows = db.auditLog.map((e) => ({
      id: e.id,
      at: e.at,
      actor: e.actor,
      action: e.action,
      target: e.target,
      category: e.category,
      severity: e.severity,
    }));
    filename = "sovereign-audit.csv";
  } else if (type === "moderation") {
    rows = db.moderation.map((m) => ({
      id: m.id,
      reportedAt: m.reportedAt,
      kind: m.kind,
      refId: m.refId,
      refLabel: m.refLabel,
      reason: m.reason,
      status: m.status,
      reporter: m.reporter,
    }));
    filename = "sovereign-moderation.csv";
  } else if (type === "licenses") {
    rows = getLicenses().map((l) => ({
      id: l.id,
      agentId: l.agentId,
      licensee: l.licensee,
      type: l.type,
      scope: l.scope,
      issuedAt: l.issuedAt,
      expiresAt: l.expiresAt ?? "",
      status: l.status,
      revenueEth: l.revenueEth ?? 0,
    }));
    filename = "sovereign-licenses.csv";
  } else if (type === "earnings") {
    rows = db.licenses
      .filter((l) => l.revenueEth)
      .map((l) => ({
        id: l.id,
        agentId: l.agentId,
        type: l.type,
        licensee: l.licensee,
        revenueEth: l.revenueEth ?? 0,
        issuedAt: l.issuedAt,
      }));
    filename = "sovereign-earnings.csv";
  } else {
    return jsonProblem(400, "Unknown export type", "Use activity, audit, moderation, licenses or earnings");
  }

  // BOM keeps Excel happy with UTF-8
  const csv = "\uFEFF" + toCsv(rows);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
