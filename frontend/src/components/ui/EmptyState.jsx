export default function EmptyState({ icon: Icon, title = "No records found", description }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {Icon && (
        <div className="mb-4 grid h-14 w-14 place-items-center rounded-3xl border border-[#e6ece8] bg-[#f4f7f5] text-[#8aa19b]">
          <Icon size={24} />
        </div>
      )}
      <p className="font-display text-base font-bold text-[#3f524e]">{title}</p>
      {description && <p className="mt-1 max-w-xs text-sm text-[#7a8b87]">{description}</p>}
    </div>
  );
}
