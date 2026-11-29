/** Card — white surface with subtle border & shadow */
export default function Card({ children, className = "", ...props }) {
  return (
    <div
      className={`rounded-2xl border border-[#e8ede9] bg-white shadow-sm ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

/** CardHeader — top section with optional border-bottom */
export function CardHeader({ children, className = "" }) {
  return (
    <div className={`border-b border-[#f0f5f1] px-5 py-4 ${className}`}>
      {children}
    </div>
  );
}

/** CardBody — padded content area */
export function CardBody({ children, className = "" }) {
  return (
    <div className={`p-5 ${className}`}>
      {children}
    </div>
  );
}
