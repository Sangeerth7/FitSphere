const variants = {
  error:   { wrap: "border-red-200 bg-red-50 text-red-700",    dot: "bg-red-400" },
  success: { wrap: "border-[#c0deca] bg-[#e8f5ee] text-[#2d6347]", dot: "bg-[#3a7c59]" },
  warning: { wrap: "border-amber-200 bg-amber-50 text-amber-700", dot: "bg-amber-400" },
  info:    { wrap: "border-sky-200 bg-sky-50 text-sky-700",    dot: "bg-sky-400" },
};

export default function Alert({ children, variant = "error", className = "" }) {
  if (!children) return null;
  const v = variants[variant];
  return (
    <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${v.wrap} ${className} animate-fade-in`}>
      <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${v.dot}`} />
      <span>{children}</span>
    </div>
  );
}
