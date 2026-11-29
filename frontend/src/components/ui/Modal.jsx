import { useEffect, useRef } from "react";
import { FiX } from "react-icons/fi";

const sizes = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
};

/**
 * Modal — light dialog with backdrop
 * title, eyebrow, onClose, size: "sm" | "md" | "lg"
 */
export default function Modal({ children, title, eyebrow, onClose, size = "md" }) {
  const panelRef = useRef(null);

  // Escape key to close
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose?.();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Lock body scroll
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  // Click-outside to close
  const handleBackdrop = (e) => {
    if (panelRef.current && !panelRef.current.contains(e.target)) onClose?.();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      onMouseDown={handleBackdrop}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-[#1a2e1f]/25 backdrop-blur-sm" />

      {/* Panel */}
      <div
        ref={panelRef}
        className={`relative w-full ${sizes[size]} animate-scale-in rounded-2xl border border-[#e8ede9] bg-white shadow-xl`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#f0f5f1] px-5 py-4">
          <div>
            {eyebrow && (
              <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3a7c59]">
                {eyebrow}
              </p>
            )}
            <h2 className="font-display text-base font-bold text-[#1a2e1f]">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="mt-0.5 shrink-0 rounded-lg p-1.5 text-[#8fa898] transition hover:bg-[#f0f5f1] hover:text-[#1a2e1f]"
            aria-label="Close dialog"
          >
            <FiX size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[80vh] overflow-y-auto px-5 py-5">{children}</div>
      </div>
    </div>
  );
}
