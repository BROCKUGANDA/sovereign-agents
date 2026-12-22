import {
  Bot,
  Box,
  Gamepad2,
  Handshake,
  Languages,
  Layers,
  LifeBuoy,
  MessageCircle,
  PenTool,
  Plug,
  Search,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";

const CAP_ICONS: Record<string, LucideIcon> = {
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

export function CapabilityIcon({ name, className }: { name: string; className?: string }) {
  const Ico = CAP_ICONS[name] ?? Box;
  return <Ico className={className} aria-hidden />;
}
