/** Mon–Sun bar chart matching Design 1's Weekly Activity card */
export default function ActivityBars({
  days = [
    { label: "M", value: 45 },
    { label: "T", value: 70 },
    { label: "W", value: 92, active: true },
    { label: "T", value: 58 },
    { label: "F", value: 82 },
    { label: "S", value: 40 },
    { label: "S", value: 65 },
  ],
  height = 96,
}) {
  const maxVal = Math.max(1, ...days.map((d) => Number(d.value) || 0));

  return (
    <div className="flex items-end justify-between gap-2.5 pt-2" style={{ height: height + 28 }}>
      {days.map((d, idx) => {
        const pct = Math.max(12, Math.round(((Number(d.value) || 0) / maxVal) * 100));
        const active = Boolean(d.active);
        return (
          <div key={`${d.label}-${idx}`} className="flex flex-1 flex-col items-center gap-2">
            <div
              className="flex w-full max-w-[26px] items-end rounded-full bg-[#f2efe9] p-0.5"
              style={{ height }}
              title={`${d.label}: ${d.value}`}
            >
              <div
                className={`w-full rounded-full transition-all duration-300 ${
                  active
                    ? "bg-[#2a9d8f] shadow-sm shadow-[#2a9d8f]/30"
                    : "bg-[#b8dcd6] hover:bg-[#8bc9bf]"
                }`}
                style={{ height: `${pct}%` }}
              />
            </div>
            <span
              className={`text-[11px] font-bold ${
                active ? "text-[#1d6e64]" : "text-[#8ea09c]"
              }`}
            >
              {d.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
