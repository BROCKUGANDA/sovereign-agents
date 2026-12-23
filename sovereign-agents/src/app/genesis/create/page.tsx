import { redirect } from "next/navigation";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Create an agent",
  description: "Start a new agent genesis in the Identity Forge.",
};

export default function GenesisCreatePage() {
  redirect("/create/identity");
}
