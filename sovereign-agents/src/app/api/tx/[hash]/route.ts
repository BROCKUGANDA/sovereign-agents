import { getTx } from "@/lib/db";
import { jsonProblem, ok } from "@/lib/api-utils";
import { isId } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ hash: string }> }) {
  const { hash } = await params;
  if (!isId(hash) && !/^0x[a-fA-F0-9]{64}$/.test(hash)) return jsonProblem(400, "Invalid transaction hash");
  const tx = getTx(hash);
  if (!tx) return jsonProblem(404, "Transaction not found");
  return ok({ tx });
}
