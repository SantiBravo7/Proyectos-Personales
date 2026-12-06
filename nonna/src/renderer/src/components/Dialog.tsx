import { type ReactNode, useEffect, useId, useRef } from "react";

type Props = { title: string; onClose: () => void; children: ReactNode };

// <dialog> nativo en modo modal: atrapa el foco y cierra con Escape.
export function Dialog({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-modal="true"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto w-full max-w-md rounded-card border border-border bg-surface p-6 text-fg backdrop:bg-black/50"
    >
      <h3 id={titleId} className="mb-4 text-title font-semibold">
        {title}
      </h3>
      {children}
    </dialog>
  );
}
