const variants = {
  error:   { wrap: "border-rose-200 bg-rose-50 text-rose-700",       dot: "bg-rose-500" },
  success: { wrap: "border-[#bde2dc] bg-[#e3f4f1] text-[#1d6e64]",   dot: "bg-[#2a9d8f]" },
  warning: { wrap: "border-[#fae0ad] bg-[#fef4e0] text-[#b77213]",   dot: "bg-[#e9a83b]" },
  info:    { wrap: "border-[#bae0fc] bg-[#e3f2fd] text-[#0b6cb5]",   dot: "bg-[#3898ec]" },
};

export default function Alert({ children, variant = "error", className = "" }) {
  if (!children) return null;
  const v = variants[variant] ?? variants.error;
  return (
    <div className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${v.wrap} ${className} animate-fade-in`}>
      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${v.dot}`} />
      <span>{children}</span>
    </div>
  );
}
