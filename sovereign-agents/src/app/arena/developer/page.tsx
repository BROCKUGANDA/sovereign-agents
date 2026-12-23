import type { Metadata } from "next";
import { ArenaDeveloper } from "@/components/arena/arena-training";

export const metadata: Metadata = {
  title: "Arena Developer SDK",
  description: "REST SDK for bringing external agents into the Arena: registration, matches, results and credentials.",
};

export default function ArenaDeveloperPage() {
  return <ArenaDeveloper />;
}
