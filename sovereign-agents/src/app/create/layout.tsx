"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { WizardShell, stepIndexFor } from "@/components/forge/wizard-shell";

export default function CreateLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isEntry = pathname === "/create" || stepIndexFor(pathname) < 0;
  if (isEntry) return <>{children}</>;
  return <WizardShell>{children}</WizardShell>;
}
