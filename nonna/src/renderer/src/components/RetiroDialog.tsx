import { type FormEvent, useState } from "react";
import { parsePesos } from "../../../shared/money.ts";
import { Dialog } from "./Dialog.tsx";
import { Field } from "./Field.tsx";
import { primaryButton, secondaryButton } from "./styles.ts";

type Props = { onClose: () => void; onSaved: () => void };

export function RetiroDialog({ onClose, onSaved }: Props) {
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason.trim()) {
      setError("Ingresá un motivo");
      return;
    }
    const amountCents = parsePesos(amount);
    if (amountCents === null || amountCents === 0) {
      setError("Monto inválido");
      return;
    }
    // Evita registrar dos veces el mismo retiro con un doble clic.
    setSaving(true);
    const result = await window.nonna.invoke("retiro:create", { amountCents, reason });
    setSaving(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    onSaved();
  }

  return (
    <Dialog title="Retiro de efectivo" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3">
        <Field label="Monto" value={amount} onChange={setAmount} inputMode="decimal" />
        <Field label="Motivo" value={reason} onChange={setReason} maxLength={200} />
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
            Registrar retiro
          </button>
        </div>
      </form>
    </Dialog>
  );
}
