/**
 * StatCard — dashboard metric card
 * icon: react-icons component
 * label: string
 * value: number | string | undefined (undefined shows skeleton)
 * iconColor: optional tailwind classes for icon wrapper bg/text
 * trend: optional { value: string, positive: boolean }
 */
export default function StatCard({ icon: Icon, label, value, iconColor = "bg-[#e8f5ee] text-[#3a7c59]", trend, className = "" }) {
  return (
    <div className={`flex flex-col gap-4 rounded-2xl border border-[#e8ede9] bg-white p-5 shadow-sm transition hover:shadow-md ${className}`}>
      <div className="flex items-center justify-between">
        <div className={`grid h-10 w-10 place-items-center rounded-xl ${iconColor}`}>
          {Icon && <Icon size={18} />}
        </div>
        {trend && (
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              trend.positive
                ? "bg-[#e8f5ee] text-[#3a7c59]"
                : "bg-red-50 text-red-500"
            }`}
          >
            {trend.positive ? "▲" : "▼"} {trend.value}
          </span>
        )}
      </div>

      <div>
        {value === undefined ? (
          <div className="h-8 w-20 animate-pulse rounded-lg bg-[#f0f5f1]" />
        ) : (
          <p className="font-display text-2xl font-bold tracking-tight text-[#1a2e1f]">
            {typeof value === "number" ? value.toLocaleString() : value}
          </p>
        )}
        <p className="mt-0.5 text-[13px] text-[#8fa898]">{label}</p>
      </div>
    </div>
  );
}
