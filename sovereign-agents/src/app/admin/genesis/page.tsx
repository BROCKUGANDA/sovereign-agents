import type { Metadata } from "next";
import { AdminGenesis } from "@/components/admin/genesis-admin";

export const metadata: Metadata = {
  title: "Genesis - Admin Console",
  description: "Genesis collections, templates, mint lifecycle monitoring and metadata recovery.",
};

export default function AdminGenesisPage() {
  return <AdminGenesis />;
}
