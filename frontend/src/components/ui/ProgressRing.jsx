/** Circular progress ring inspired by Design 1 */
export default function ProgressRing({
  percent = 75,
  size = 104,
  stroke = 10,
  color = "#2a9d8f",
  trackColor = "#e3f4f1",
  label,
}) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={trackColor}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.5s ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-xl font-extrabold text-[#162623]">
          {Math.round(clamped)}%
        </span>
        {label && (
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7a8b87]">
            {label}
          </span>
        )}
      </div>
    </div>
  );
}
