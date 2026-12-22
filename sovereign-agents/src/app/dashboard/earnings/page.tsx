import type { Metadata } from "next";
import { Earnings } from "@/components/dashboard/earnings";

export const metadata: Metadata = {
  title: "Earnings — Dashboard",
  description: "Royalties, license revenue, payout control and per-agent revenue distribution.",
};

export default function DashboardEarningsPage() {
  return <Earnings />;
}
