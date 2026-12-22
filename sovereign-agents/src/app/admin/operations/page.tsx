import type { Metadata } from "next";
import { AdminOperations } from "@/components/admin/operations-view";

export const metadata: Metadata = {
  title: "Operations — Admin Console",
  description: "Infrastructure metrics, background jobs, feature flags and error monitoring.",
};

export default function AdminOperationsPage() {
  return <AdminOperations />;
}
