const PETALS = [
  [225, "fill-lumi"],
  [315, "fill-rana"],
  [45, "fill-(--nara-bright)"],
  [135, "fill-kavi"],
] as const;

/** A picture frame that is also a speech bubble, holding one kawung motif: four agents, one artwork. */
export function LogoMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={`shrink-0 ${className}`}>
      <path d="M1.5 1.5H30.5V25.5H15.5L7.5 31.5V25.5H1.5Z" className="fill-ink" />
      <path d="M5 5H27V22H5Z" className="fill-surface" />
      <g className="petals">
        {PETALS.map(([angle, fill]) => (
          <ellipse
            key={angle}
            cx={5}
            rx={4.7}
            ry={2.75}
            transform={`translate(16 13.5) rotate(${angle})`}
            className={fill}
          />
        ))}
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <span className="logo inline-flex items-center gap-2 font-semibold tracking-tight">
      <LogoMark />
      REMBUK
    </span>
  );
}
