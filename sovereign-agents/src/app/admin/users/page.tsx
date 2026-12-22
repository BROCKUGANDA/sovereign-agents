import type { Metadata } from "next";
import { AdminUsers } from "@/components/admin/users-view";

export const metadata: Metadata = {
  title: "Users — Admin Console",
  description: "Wallets, creators and studios — verification, standing and platform activity.",
};

export default function AdminUsersPage() {
  return <AdminUsers />;
}
