export default function Loading({ label = "Loading data…" }) {
  return (
    <div className="flex items-center justify-center gap-3 py-14 text-sm text-[#8fa898]">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#e8ede9] border-t-[#3a7c59]" />
      <span>{label}</span>
    </div>
  );
}
