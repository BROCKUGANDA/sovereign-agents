"use client";

import {
  MessageCircle,
  Search,
  PenTool,
  Layers,
  LifeBuoy,
  Box,
  Gamepad2,
  Plug,
  Bot,
  Languages,
  TrendingUp,
  Handshake,
  type LucideIcon,
} from "lucide-react";

/* ── capability id → lucide icon map (client-safe module) ── */

const MAP: Record<string, LucideIcon> = {
  conversation: MessageCircle,
  research: Search,
  content: PenTool,
  "asset-mgmt": Layers,
  assistance: LifeBuoy,
  spatial: Box,
  game: Gamepad2,
  "external-api": Plug,
  autonomous: Bot,
  translation: Languages,
  prediction: TrendingUp,
  negotiation: Handshake,
};

export function CapIcon({ id, className }: { id: string; className?: string }) {
  const Icon = MAP[id];
  if (!Icon) return null;
  return <Icon className={className} aria-hidden />;
}

export const CAP_ICON_MAP = MAP;
