export default function PageHeader({ eyebrow, title, description, actions, action, className = "" }) {
  const trailing = actions || action;
  return (
    <div className={`flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between ${className}`}>
      <div className="min-w-0 flex-1">
        {eyebrow && (
          <span className="mb-2 inline-flex items-center rounded-full bg-[#e3f4f1] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#1d6e64]">
            {eyebrow}
          </span>
        )}
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#162623] sm:text-[28px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[#6b7d79]">{description}</p>
        )}
      </div>
      {trailing && (
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">{trailing}</div>
      )}
    </div>
  );
}
