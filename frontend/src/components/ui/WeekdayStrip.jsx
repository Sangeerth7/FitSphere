/** Mon–Sun circular pill day strip inspired by Design 2 */
export default function WeekdayStrip({ items, selectedKey, onSelect }) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1">
      {items.map((item) => {
        const active = item.key === selectedKey;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onSelect(item.key)}
            className={`flex min-w-[54px] flex-col items-center justify-center rounded-2xl border px-3 py-2.5 transition ${
              active
                ? "border-[#2a9d8f] bg-[#2a9d8f] text-white shadow-md shadow-[#2a9d8f]/25"
                : "border-[#e6ece8] bg-white text-[#4c5e5a] hover:border-[#b9d0c9] hover:bg-[#f5faf9]"
            }`}
          >
            <span className={`text-[10px] font-bold uppercase tracking-wider ${active ? "text-white/85" : "text-[#8ea09c]"}`}>
              {item.short}
            </span>
            <span className="mt-0.5 font-display text-sm font-extrabold">
              {item.badge}
            </span>
          </button>
        );
      })}
    </div>
  );
}
