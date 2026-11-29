/**
 * Button — light theme, soft green primary
 * variant: "primary" | "secondary" | "danger" | "ghost"
 * size: "sm" | "md" | "lg"
 */
const base =
  "inline-flex items-center justify-center gap-1.5 font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3a7c59]/30 disabled:cursor-not-allowed disabled:opacity-60 select-none";

const sizes = {
  sm: "h-8 rounded-lg px-3 text-[12px]",
  md: "h-9 rounded-xl px-4 text-[13px]",
  lg: "h-10 rounded-xl px-5 text-sm",
};

const variants = {
  primary:   "bg-[#3a7c59] text-white shadow-sm shadow-[#3a7c59]/20 hover:bg-[#2d6347] active:bg-[#26533c]",
  secondary: "border border-[#d1ddd3] bg-white text-[#4a5c4f] shadow-sm hover:bg-[#f0f5f1] hover:border-[#b8c9bb]",
  danger:    "bg-red-500 text-white shadow-sm hover:bg-red-600 active:bg-red-700",
  ghost:     "text-[#4a5c4f] hover:bg-[#f0f5f1] hover:text-[#1a2e1f]",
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
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...props}
    >
      {loading && (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/30 border-t-current" />
      )}
      {children}
    </button>
  );
}
