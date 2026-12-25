import { useEffect, useId, useRef, type ReactNode } from "react";
import { useEscape } from "../useEscape.ts";

/**
 * A dialog that the player can close: with the cross at the top right (phase 055, where people look for it), with
 * Escape, or with a click beside it. The cross is named by `closeLabel` for screen readers. The focus goes into the
 * dialog when it opens: to the field with `autoFocus` inside, otherwise to the cross.
 */
export function Modal({
  title,
  closeLabel,
  className = "",
  onClose,
  children,
}: {
  title: ReactNode;
  closeLabel: string;
  /** Class of this kind of dialog, beside "modal". */
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const cross = useRef<HTMLButtonElement>(null);
  useEscape(onClose);
  useEffect(() => {
    if (!dialog.current?.contains(document.activeElement)) cross.current?.focus();
  }, []);
  return (
    <div className="modal-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={dialog} className={`modal ${className}`.trim()} role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className="modal__head">
          <h2 id={id} className="modal__title">
            {title}
          </h2>
          <button
            ref={cross}
            type="button"
            className="button button--ghost button--icon modal__close"
            aria-label={closeLabel}
            title={closeLabel}
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
