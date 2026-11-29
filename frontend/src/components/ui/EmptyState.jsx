export default function EmptyState({ icon: Icon, title = "No records found", description }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      {Icon && (
        <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-[#e8ede9] bg-[#f5f7f5] text-[#b8c9bb]">
          <Icon size={24} />
        </div>
      )}
      <p className="font-display text-base font-semibold text-[#4a5c4f]">{title}</p>
      {description && <p className="mt-1 max-w-xs text-sm text-[#8fa898]">{description}</p>}
    </div>
  );
}
