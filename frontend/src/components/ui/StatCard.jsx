export default function StatCard({
  icon: Icon,
  label,
  value,
  iconColor = "bg-[#e3f4f1] text-[#2a9d8f]",
  trend,
  className = "",
}) {
  return (
    <div
      className={`flex flex-col gap-4 rounded-3xl border border-[#e6ece8] bg-white/95 p-5 shadow-[0_10px_28px_-14px_rgba(22,38,35,0.10)] backdrop-blur-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-14px_rgba(22,38,35,0.14)] ${className}`}
    >
      <div className="flex items-center justify-between">
        <div className={`grid h-11 w-11 place-items-center rounded-2xl ${iconColor}`}>
          {Icon && <Icon size={19} />}
        </div>
        {trend && (
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              trend.positive
                ? "bg-[#e3f4f1] text-[#1d6e64]"
                : "bg-[#fdece6] text-[#c8563a]"
            }`}
          >
            {trend.positive ? "▲" : "▼"} {trend.value}
          </span>
        )}
      </div>

      <div>
        {value === undefined ? (
          <div className="h-8 w-20 animate-pulse rounded-xl bg-[#eef3f1]" />
        ) : (
          <p className="font-display text-2xl font-extrabold tracking-tight text-[#162623]">
            {typeof value === "number" ? value.toLocaleString() : value}
          </p>
        )}
        <p className="mt-1 text-[13px] font-medium text-[#7a8b87]">{label}</p>
      </div>
    </div>
  );
}
