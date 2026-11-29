/**
 * Badge — soft colored status pill
 * variant: "green" | "emerald" | "amber" | "red" | "blue" | "slate" | "rose" | "default"
 */
const variants = {
  green:   "bg-[#e8f5ee] text-[#2d6347] border border-[#c0deca]",
  teal:    "bg-[#e8f5ee] text-[#2d6347] border border-[#c0deca]",
  emerald: "bg-[#e6f7ef] text-[#1e7a4d] border border-[#b8e4cc]",
  amber:   "bg-amber-50 text-amber-700 border border-amber-200",
  red:     "bg-red-50 text-red-600 border border-red-200",
  blue:    "bg-sky-50 text-sky-600 border border-sky-200",
  slate:   "bg-slate-100 text-slate-500 border border-slate-200",
  rose:    "bg-rose-50 text-rose-600 border border-rose-200",
  default: "bg-gray-100 text-gray-500 border border-gray-200",
};

export default function Badge({ children, variant = "default", className = "" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-none tracking-wide ${variants[variant] ?? variants.default} ${className}`}
    >
      {children}
    </span>
  );
}
