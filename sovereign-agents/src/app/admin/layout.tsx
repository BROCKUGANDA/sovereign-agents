import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/shell";

export const metadata: Metadata = {
  title: "Admin Console — Sovereign Agents",
  description:
    "Enterprise operations console — system health, users, marketplace supervision, contract registry, integrations, audit trail and live operations.",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
