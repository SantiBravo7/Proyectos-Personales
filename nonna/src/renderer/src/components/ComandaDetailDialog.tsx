import { useState } from "react";
import { formatDateTime } from "../../../shared/dates.ts";
import type { Comanda } from "../../../shared/ipc.ts";
import { formatCents } from "../../../shared/money.ts";
import { Dialog } from "./Dialog.tsx";
import { Field } from "./Field.tsx";
import { primaryButton, secondaryButton } from "./styles.ts";

export const PAYMENT_LABELS = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
} as const;

type Props = { comanda: Comanda; onClose: () => void; onVoided: () => void };

export function ComandaDetailDialog({ comanda, onClose, onVoided }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const canVoid = !comanda.sessionClosed && comanda.voidedAt === null;

  async function confirmVoid() {
    setSaving(true);
    const result = await window.nonna.invoke("comanda:void", {
      id: comanda.id,
      reason: reason.trim() || null,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    onVoided();
  }

  return (
    <Dialog title={`Comanda #${comanda.number}`} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="text-body text-fg-muted">
          {formatDateTime(comanda.createdAt)} · {PAYMENT_LABELS[comanda.paymentMethod]}
          {comanda.voidedAt ? <strong className="ml-2 text-destructive">Anulada</strong> : null}
        </p>
        <ul className="flex flex-col gap-2">
          {comanda.lines.map((line) => (
            <li key={line.id} className="flex gap-3 text-body">
              <span className="grow">
                {line.quantity} × {line.itemName}
                {line.garnishName ? ` con ${line.garnishName}` : ""}
              </span>
              <span className="font-semibold text-price">{formatCents(line.lineTotalCents)}</span>
            </li>
          ))}
        </ul>
        <p className="text-body font-semibold">Total {formatCents(comanda.totalCents)}</p>
        {comanda.voidReason ? (
          <p className="text-small text-fg-muted">Motivo: {comanda.voidReason}</p>
        ) : null}
        {confirming ? (
          <Field label="Motivo (opcional)" value={reason} onChange={setReason} maxLength={200} />
        ) : null}
        {error ? (
          <p role="alert" className="text-body text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cerrar
          </button>
          {canVoid && !confirming ? (
            <button type="button" onClick={() => setConfirming(true)} className={primaryButton}>
              Anular comanda
            </button>
          ) : null}
          {canVoid && confirming ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void confirmVoid()}
              className={primaryButton}
            >
              Confirmar anulación
            </button>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}
