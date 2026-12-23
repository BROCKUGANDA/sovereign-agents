export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden>
      <defs>
        <linearGradient id="lg-mark" x1="0" y1="0" x2="40" y2="40">
          <stop offset="0%" stopColor="#2ee6a8" />
          <stop offset="55%" stopColor="#3fd9ff" />
          <stop offset="100%" stopColor="#8f7bff" />
        </linearGradient>
      </defs>
      <ellipse cx="20" cy="20" rx="17" ry="6.8" stroke="url(#lg-mark)" strokeWidth="1.3" opacity="0.85" transform="rotate(-24 20 20)" />
      <ellipse cx="20" cy="20" rx="17" ry="6.8" stroke="url(#lg-mark)" strokeWidth="1.1" opacity="0.5" transform="rotate(38 20 20)" />
      <polygon points="20,9.5 28.5,14.6 28.5,25.4 20,30.5 11.5,25.4 11.5,14.6" fill="url(#lg-mark)" fillOpacity="0.22" stroke="url(#lg-mark)" strokeWidth="1.4" />
      <circle cx="20" cy="20" r="3.4" fill="url(#lg-mark)" />
      <circle cx="34.4" cy="13.2" r="1.6" fill="#3fd9ff" />
    </svg>
  );
}
