import { type FormEvent, useState } from "react";
import { formatCents, parsePesos } from "../../../shared/money.ts";
import { Dialog } from "./Dialog.tsx";
import { Field } from "./Field.tsx";
import { primaryButton, secondaryButton } from "./styles.ts";

type Props = { expectedCents: number; onClose: () => void; onClosed: () => void };

export function CloseCashDialog({ expectedCents, onClose, onClosed }: Props) {
  const [counted, setCounted] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const countedCents = parsePesos(counted);
  const difference = countedCents === null ? null : countedCents - expectedCents;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (countedCents === null) {
      setError("Monto inválido");
      return;
    }
    setSaving(true);
    const result = await window.nonna.invoke("session:close", { countedCents });
    setSaving(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    onClosed();
  }

  return (
    <Dialog title="Cerrar caja" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3">
        <Field label="Contado" value={counted} onChange={setCounted} inputMode="decimal" />
        <div aria-live="polite" className="text-body">
          <p>Esperado {formatCents(expectedCents)}</p>
          {countedCents === null || difference === null ? null : (
            <>
              <p>Contado {formatCents(countedCents)}</p>
              <p className={difference < 0 ? "font-semibold text-destructive" : "font-semibold"}>
                Diferencia {formatCents(difference)}
              </p>
            </>
          )}
        </div>
        {error ? (
          <p role="alert" className="text-body text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className={primaryButton}>
            Confirmar cierre
          </button>
        </div>
      </form>
    </Dialog>
  );
}
