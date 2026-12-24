import type { AgentForm, Rarity } from "@/lib/types";
import { hashSeed } from "@/lib/utils";
import { cn } from "@/lib/utils";

/* deterministic pseudo-random generator from a seed */
function mulberry(seed: number) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rarityColor: Record<Rarity, string> = {
  standard: "rgba(148,163,184,0.35)",
  rare: "rgba(63,217,255,0.6)",
  epic: "rgba(143,123,255,0.65)",
  mythic: "rgba(232,121,249,0.7)",
};

export function AgentPortrait({
  form,
  seed,
  className,
  showRarity,
  intensity = 1,
}: {
  form: Pick<AgentForm, "type" | "primary" | "secondary">;
  seed: string;
  className?: string;
  showRarity?: Rarity;
  intensity?: number;
}) {
  const rnd = mulberry(hashSeed(seed));
  const { primary, secondary, type } = form;
  const gid = `g${hashSeed(seed) % 100000}`;
  const p = primary;
  const s = secondary;

  const particles = Array.from({ length: 14 }, () => ({
    x: 20 + rnd() * 200,
    y: 20 + rnd() * 200,
    r: 0.8 + rnd() * 1.8,
    o: 0.25 + rnd() * 0.55,
    d: 2.5 + rnd() * 4,
  }));

  return (
    <div className={cn("agent-portrait-bg relative overflow-hidden", className)}>
      <svg viewBox="0 0 240 240" className="agent-portrait-svg size-full" role="img" aria-label={`Agent portrait — ${type}`}>
        <defs>
          <radialGradient id={`${gid}bg`} cx="50%" cy="42%" r="75%">
            <stop offset="0%" stopColor={p} stopOpacity={0.16 * intensity} />
            <stop offset="55%" stopColor={s} stopOpacity={0.05 * intensity} />
            <stop offset="100%" stopColor="#030409" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${gid}core`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={p} />
            <stop offset="100%" stopColor={s} />
          </linearGradient>
          <linearGradient id={`${gid}line`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={p} stopOpacity="0" />
            <stop offset="50%" stopColor={p} stopOpacity="0.8" />
            <stop offset="100%" stopColor={p} stopOpacity="0" />
          </linearGradient>
          <filter id={`${gid}glow`} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="7" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* atmosphere */}
        <rect width="240" height="240" fill={`url(#${gid}bg)`} />
        {particles.map((pt, i) => (
          <circle key={i} cx={pt.x} cy={pt.y} r={pt.r} fill={i % 3 === 0 ? s : p} opacity={pt.o}>
            <animate attributeName="opacity" values={`${pt.o};${pt.o * 0.15};${pt.o}`} dur={`${pt.d}s`} repeatCount="indefinite" begin={`${rnd() * 3}s`} />
          </circle>
        ))}

        {type === "oracle" && (
          <g>
            {[74, 92, 110].map((r, i) => (
              <ellipse
                key={i}
                cx="120" cy="120" rx={r} ry={r * 0.42}
                fill="none" stroke={i === 1 ? s : p}
                strokeOpacity={0.4 - i * 0.08}
                strokeWidth={0.8}
                transform={`rotate(${i * 32 - 24} 120 120)`}
              />
            ))}
            <g filter={`url(#${gid}glow)`}>
              <polygon points="120,58 172,90 172,150 120,182 68,150 68,90" fill={`url(#${gid}core)`} fillOpacity="0.9" />
              <polygon points="120,58 172,90 172,150 120,182 68,150 68,90" fill="none" stroke={p} strokeWidth="1.4" />
              <polygon points="120,78 155,98 155,142 120,162 85,142 85,98" fill="none" stroke="#ffffff" strokeOpacity="0.5" strokeWidth="0.7" />
              <circle cx="120" cy="120" r="14" fill="#030409" />
              <circle cx="120" cy="120" r="9" fill={p}>
                <animate attributeName="r" values="9;11;9" dur="3.4s" repeatCount="indefinite" />
              </circle>
            </g>
            <circle cx="194" cy="88" r="2.6" fill={s} />
            <circle cx="46" cy="148" r="2" fill={p} />
            <line x1="120" y1="8" x2="120" y2="40" stroke={`url(#${gid}line)`} strokeWidth="1.2" />
            <line x1="120" y1="200" x2="120" y2="232" stroke={`url(#${gid}line)`} strokeWidth="1.2" />
          </g>
        )}

        {type === "sentinel" && (
          <g>
            <g filter={`url(#${gid}glow)`}>
              <polygon points="120,44 190,84 190,156 120,196 50,156 50,84" fill={`url(#${gid}core)`} fillOpacity="0.14" />
              <polygon points="120,44 190,84 190,156 120,196 50,156 50,84" fill="none" stroke={p} strokeWidth="1.6" />
              <polygon points="120,68 168,96 168,144 120,172 72,144 72,96" fill={`url(#${gid}core)`} fillOpacity="0.85" />
            </g>
            <line x1="72" y1="96" x2="168" y2="96" stroke="#030409" strokeOpacity="0.5" strokeWidth="1" />
            <line x1="72" y1="120" x2="168" y2="120" stroke="#030409" strokeOpacity="0.35" strokeWidth="1" />
            <line x1="72" y1="144" x2="168" y2="144" stroke="#030409" strokeOpacity="0.5" strokeWidth="1" />
            <g filter={`url(#${gid}glow)`}>
              <circle cx="120" cy="120" r="11" fill={s}>
                <animate attributeName="fill-opacity" values="1;0.55;1" dur="2.6s" repeatCount="indefinite" />
              </circle>
            </g>
            <line x1="12" y1="120" x2="44" y2="120" stroke={`url(#${gid}line)`} strokeWidth="1.4" />
            <line x1="196" y1="120" x2="228" y2="120" stroke={`url(#${gid}line)`} strokeWidth="1.4" />
            <polygon points="120,20 128,34 112,34" fill={s} opacity="0.85" />
          </g>
        )}

        {type === "nomad" && (
          <g>
            <g filter={`url(#${gid}glow)`} fill="none">
              <path d="M 120 40 C 190 60, 190 180, 120 200 C 50 180, 50 60, 120 40" stroke={p} strokeWidth="1.6" strokeOpacity="0.9" />
              <path d="M 120 58 C 164 74, 164 166, 120 182 C 76 166, 76 74, 120 58" stroke={s} strokeWidth="1.1" strokeOpacity="0.7" />
              <path d="M 120 76 C 142 86, 142 154, 120 164 C 98 154, 98 86, 120 76" stroke={p} strokeWidth="0.8" strokeOpacity="0.5" />
            </g>
            {[0, 1, 2, 3].map((i) => (
              <circle key={i} r="3.2" fill={i % 2 ? s : p}>
                <animateMotion
                  dur={`${5 + i * 1.4}s`}
                  repeatCount="indefinite"
                  path={`M 120 40 C 190 60, 190 180, 120 200 C 50 180, 50 60, 120 40`}
                  begin={`${i * 0.9}s`}
                />
              </circle>
            ))}
            <g filter={`url(#${gid}glow)`}>
              <circle cx="120" cy="120" r="13" fill={`url(#${gid}core)`} />
              <circle cx="120" cy="120" r="18" fill="none" stroke={s} strokeWidth="0.8" strokeOpacity="0.6" />
            </g>
            <circle cx="34" cy="70" r="1.6" fill={s} opacity="0.7" />
            <circle cx="206" cy="166" r="2" fill={p} opacity="0.7" />
          </g>
        )}

        {type === "warden" && (
          <g>
            <g fill="none" stroke={s} strokeWidth="1" strokeOpacity="0.45">
              <circle cx="120" cy="120" r="86" />
              {[0, 60, 120].map((a) => (
                <ellipse key={a} cx="120" cy="120" rx="86" ry="30" transform={`rotate(${a} 120 120)`} />
              ))}
            </g>
            <g filter={`url(#${gid}glow)`}>
              <circle cx="120" cy="120" r="58" fill={`url(#${gid}core)`} fillOpacity="0.2" />
              <circle cx="120" cy="120" r="58" fill="none" stroke={p} strokeWidth="1.6" />
              <rect x="88" y="88" width="64" height="64" rx="6" transform="rotate(45 120 120)" fill={`url(#${gid}core)`} fillOpacity="0.9" />
              <rect x="102" y="102" width="36" height="36" rx="4" transform="rotate(45 120 120)" fill="#030409" />
              <circle cx="120" cy="120" r="8" fill={p}>
                <animate attributeName="r" values="8;10;8" dur="2.2s" repeatCount="indefinite" />
              </circle>
            </g>
            {[0, 90, 180, 270].map((a) => {
              const rad = (a * Math.PI) / 180;
              return (
                <g key={a}>
                  <line
                    x1={120 + Math.cos(rad) * 58} y1={120 + Math.sin(rad) * 58}
                    x2={120 + Math.cos(rad) * 86} y2={120 + Math.sin(rad) * 86}
                    stroke={p} strokeWidth="1.2" strokeOpacity="0.7"
                  />
                  <circle cx={120 + Math.cos(rad) * 86} cy={120 + Math.sin(rad) * 86} r="2.4" fill={s} />
                </g>
              );
            })}
          </g>
        )}

        {/* corner brackets */}
        <g stroke={p} strokeWidth="1" strokeOpacity="0.5" fill="none">
          <path d="M 14 14 h 16 M 14 14 v 16" />
          <path d="M 226 14 h -16 M 226 14 v 16" />
          <path d="M 14 226 h 16 M 14 226 v -16" />
          <path d="M 226 226 h -16 M 226 226 v -16" />
        </g>

        {showRarity && (
          <rect x="4" y="4" width="232" height="232" rx="10" fill="none" stroke={rarityColor[showRarity]} strokeWidth="1.6" />
        )}
      </svg>
    </div>
  );
}
