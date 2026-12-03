/** Card — Frosted white surface with soft corners & warm elevation */
export default function Card({ children, className = "", ...props }) {
  return (
    <div
      className={`rounded-3xl border border-[#e6ece8] bg-white/95 shadow-[0_10px_30px_-14px_rgba(22,38,35,0.10)] backdrop-blur-sm ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

/** CardHeader — top section with subtle divider */
export function CardHeader({ children, className = "" }) {
  return (
    <div className={`border-b border-[#eff4f1] px-6 py-4 ${className}`}>
      {children}
    </div>
  );
}

/** CardBody — padded content area */
export function CardBody({ children, className = "" }) {
  return (
    <div className={`p-6 ${className}`}>
      {children}
    </div>
  );
}
