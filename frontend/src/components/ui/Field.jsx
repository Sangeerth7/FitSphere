/**
 * Field, SelectField, CheckField — light-themed form inputs
 */
const inputClass =
  "mt-1.5 w-full rounded-xl border border-[#d1ddd3] bg-white px-3 py-2.5 text-sm text-[#1a2e1f] placeholder-[#b8c9bb] outline-none transition focus:border-[#3a7c59] focus:ring-2 focus:ring-[#3a7c59]/15";

export function Field({ label, name, as: As = "input", children, className = "", ...props }) {
  return (
    <label className={`block text-[13px] font-semibold text-[#4a5c4f] ${className}`}>
      {label}
      <As
        name={name}
        className={`${inputClass} ${As === "textarea" ? "min-h-[80px] resize-y" : ""}`}
        {...props}
      >
        {children}
      </As>
    </label>
  );
}

export function SelectField({ label, name, children, className = "", ...props }) {
  return (
    <label className={`block text-[13px] font-semibold text-[#4a5c4f] ${className}`}>
      {label}
      <select name={name} className={`${inputClass} cursor-pointer`} {...props}>
        {children}
      </select>
    </label>
  );
}

export function CheckField({ label, name, ...props }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#d1ddd3] bg-white px-3 py-2.5 text-sm font-medium text-[#4a5c4f] transition hover:border-[#b8c9bb]">
      <input type="checkbox" name={name} className="h-4 w-4 cursor-pointer accent-[#3a7c59]" {...props} />
      {label}
    </label>
  );
}

export default Field;
