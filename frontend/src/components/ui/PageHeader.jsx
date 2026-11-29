/**
 * PageHeader — consistent page title area
 * eyebrow: small label above title
 * title: h1 heading
 * description: subtitle text
 * actions: ReactNode (buttons etc)
 */
export default function PageHeader({ eyebrow, title, description, actions, className = "" }) {
  return (
    <div className={`flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between ${className}`}>
      <div className="min-w-0 flex-1">
        {eyebrow && (
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3a7c59]">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-xl font-bold text-[#1a2e1f] sm:text-2xl">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[#8fa898]">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
