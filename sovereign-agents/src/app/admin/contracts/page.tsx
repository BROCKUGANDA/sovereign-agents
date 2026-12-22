import type { Metadata } from "next";
import { AdminContracts } from "@/components/admin/contracts-view";

export const metadata: Metadata = {
  title: "Contracts — Admin Console",
  description: "Contract registry — verified addresses, standards, deployment pipeline and emergency controls.",
};

export default function AdminContractsPage() {
  return <AdminContracts />;
}
