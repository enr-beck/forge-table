import type { ReactNode, Ref } from "react";

/**
 * Head of a dialog that the player can close (phase 055): the title and a cross at the top right, where people look
 * for it, instead of a lone "Close" button at the bottom. The cross is named by `closeLabel` for screen readers.
 */
export function ModalHead({
  id,
  title,
  closeLabel,
  onClose,
  closeRef,
}: {
  /** id of the title, for the dialog's aria-labelledby. */
  id: string;
  title: ReactNode;
  closeLabel: string;
  onClose: () => void;
  /** For dialogs that put the focus on the close button when they open. */
  closeRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <div className="modal__head">
      <h2 id={id} className="modal__title">
        {title}
      </h2>
      <button
        ref={closeRef}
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
  );
}
