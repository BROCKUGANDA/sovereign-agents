export function Background() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
      {/* aurora glows — colors adapt to theme via .aurora-* classes */}
      <div className="aurora-blob aurora-blob-a animate-aurora-a -left-[15%] -top-[20%] size-[60vmax] opacity-[0.16]" />
      <div className="aurora-blob aurora-blob-b animate-aurora-b -right-[20%] top-[8%] size-[55vmax] opacity-[0.14]" />
      <div className="aurora-blob aurora-blob-c animate-aurora-a -bottom-[28%] left-[18%] size-[52vmax] opacity-[0.1]" />
      <div className="aurora-blob aurora-blob-d animate-aurora-b right-[22%] bottom-[6%] size-[40vmax] opacity-[0.09]" />
      {/* fine grid */}
      <div className="grid-bg absolute inset-0 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_0%,black_10%,transparent_75%)]" />
      {/* vignette */}
      <div className="vignette absolute inset-0" />
    </div>
  );
}
