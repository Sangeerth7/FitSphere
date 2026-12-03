/**
 * Button — Mint Teal + Warm Coral wellness styling
 * variant: "primary" | "coral" | "secondary" | "danger" | "ghost"
 * size: "sm" | "md" | "lg"
 */
const base =
  "inline-flex items-center justify-center gap-1.5 font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2a9d8f]/30 disabled:cursor-not-allowed disabled:opacity-60 select-none";

const sizes = {
  sm: "h-8 rounded-full px-3.5 text-[12px]",
  md: "h-10 rounded-full px-5 text-[13px]",
  lg: "h-11 rounded-full px-6 text-sm",
};

const variants = {
  primary:   "bg-[#2a9d8f] text-white shadow-sm shadow-[#2a9d8f]/25 hover:bg-[#21867a] active:bg-[#1d6e64]",
  coral:     "bg-[#f28466] text-white shadow-sm shadow-[#f28466]/25 hover:bg-[#e36f50] active:bg-[#d15c3e]",
  secondary: "border border-[#dce6e2] bg-white/90 text-[#3f524e] shadow-sm hover:bg-[#f2f7f5] hover:border-[#b9d0c9]",
  danger:    "bg-rose-500 text-white shadow-sm hover:bg-rose-600 active:bg-rose-700",
  ghost:     "text-[#4c5e5a] hover:bg-[#eef5f2] hover:text-[#162623]",
};

export default function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  type = "button",
  className = "",
  ...props
}) {
  return (
    <button
      type={type}
      disabled={loading || props.disabled}
      className={`${base} ${sizes[size]} ${variants[variant] ?? variants.primary} ${className}`}
      {...props}
    >
      {loading && (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/30 border-t-current" />
      )}
      {children}
    </button>
  );
}
