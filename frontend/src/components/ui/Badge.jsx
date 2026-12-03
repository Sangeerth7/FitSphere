const variants = {
  green:   "bg-[#e3f4f1] text-[#1d6e64] border border-[#bde2dc]",
  teal:    "bg-[#e3f4f1] text-[#1d6e64] border border-[#bde2dc]",
  emerald: "bg-[#e3f4f1] text-[#1d6e64] border border-[#bde2dc]",
  coral:   "bg-[#fdece6] text-[#c8563a] border border-[#f8cbbe]",
  amber:   "bg-[#fef4e0] text-[#b77213] border border-[#fae0ad]",
  red:     "bg-rose-50 text-rose-600 border border-rose-200",
  rose:    "bg-rose-50 text-rose-600 border border-rose-200",
  blue:    "bg-[#e3f2fd] text-[#0b6cb5] border border-[#bae0fc]",
  sky:     "bg-[#e3f2fd] text-[#0b6cb5] border border-[#bae0fc]",
  violet:  "bg-[#eeecfd] text-[#5e4cd6] border border-[#d4cdfb]",
  slate:   "bg-[#f2efe9] text-[#526561] border border-[#e3ded4]",
  default: "bg-[#f2efe9] text-[#526561] border border-[#e3ded4]",
};

export default function Badge({ children, variant = "default", className = "" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none tracking-wide ${variants[variant] ?? variants.default} ${className}`}
    >
      {children}
    </span>
  );
}
