const inputClass =
  "mt-1.5 w-full rounded-2xl border border-[#dce6e2] bg-white px-3.5 py-2.5 text-sm text-[#162623] placeholder-[#9baba7] outline-none transition focus:border-[#2a9d8f] focus:ring-4 focus:ring-[#2a9d8f]/12";

export function Field({ label, name, as: As = "input", children, className = "", ...props }) {
  return (
    <label className={`block text-[13px] font-semibold text-[#3f524e] ${className}`}>
      {label}
      <As
        name={name}
        className={`${inputClass} ${As === "textarea" ? "min-h-[86px] resize-y" : ""}`}
        {...props}
      >
        {children}
      </As>
    </label>
  );
}

export function SelectField({ label, name, children, className = "", ...props }) {
  return (
    <label className={`block text-[13px] font-semibold text-[#3f524e] ${className}`}>
      {label}
      <select name={name} className={`${inputClass} cursor-pointer`} {...props}>
        {children}
      </select>
    </label>
  );
}

export function CheckField({ label, name, ...props }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[#dce6e2] bg-white px-3.5 py-2.5 text-sm font-medium text-[#3f524e] transition hover:border-[#2a9d8f]/60">
      <input type="checkbox" name={name} className="h-4 w-4 cursor-pointer accent-[#2a9d8f]" {...props} />
      {label}
    </label>
  );
}

export default Field;
