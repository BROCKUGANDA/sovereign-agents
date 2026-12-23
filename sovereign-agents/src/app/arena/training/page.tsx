import type { Metadata } from "next";
import { ArenaTraining } from "@/components/arena/arena-training";

export const metadata: Metadata = {
  title: "Training Grounds",
  description: "Practice environments, capability diagnostics and agent testing before competitive entry.",
};

export default function ArenaTrainingPage() {
  return <ArenaTraining />;
}
