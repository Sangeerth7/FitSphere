export default function Loading({ label = "Loading data…" }) {
  return (
    <div className="flex items-center justify-center gap-3 py-14 text-sm text-[#7a8b87]">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#e3f4f1] border-t-[#2a9d8f]" />
      <span>{label}</span>
    </div>
  );
}
