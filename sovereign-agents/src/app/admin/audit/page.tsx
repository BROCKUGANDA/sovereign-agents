import type { Metadata } from "next";
import { AdminAudit } from "@/components/admin/audit-view";

export const metadata: Metadata = {
  title: "Audit Log — Admin Console",
  description: "Append-only, hash-chained record of every administrative action.",
};

export default function AdminAuditPage() {
  return <AdminAudit />;
}
