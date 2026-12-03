import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { FiX } from "react-icons/fi";

const sizes = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
};

export default function Modal({ children, title, eyebrow, onClose, size = "md" }) {
  const panelRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose?.();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  const handleBackdrop = (e) => {
    if (panelRef.current && !panelRef.current.contains(e.target)) onClose?.();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      onMouseDown={handleBackdrop}
    >
      <div className="fixed inset-0 bg-[#162623]/35 backdrop-blur-sm" />
      <div
        ref={panelRef}
        className={`relative z-10 flex max-h-[90vh] w-full flex-col ${sizes[size]} animate-scale-in rounded-3xl border border-[#e6ece8] bg-white shadow-2xl`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#eff4f1] px-6 py-4">
          <div>
            {eyebrow && (
              <p className="mb-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-[#2a9d8f]">
                {eyebrow}
              </p>
            )}
            <h2 className="font-display text-lg font-extrabold text-[#162623]">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="mt-0.5 shrink-0 rounded-full p-1.5 text-[#7a8b87] transition hover:bg-[#eef5f2] hover:text-[#162623]"
            aria-label="Close dialog"
          >
            <FiX size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
