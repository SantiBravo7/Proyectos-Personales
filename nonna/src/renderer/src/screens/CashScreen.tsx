import { useCallback, useEffect, useState } from "react";
import { formatTime } from "../../../shared/dates.ts";
import type { Retiro, SessionSummary } from "../../../shared/ipc.ts";
import { formatCents } from "../../../shared/money.ts";
import { CloseCashDialog } from "../components/CloseCashDialog.tsx";
import { OpenCashForm } from "../components/OpenCashForm.tsx";
import { RetiroDialog } from "../components/RetiroDialog.tsx";
import { primaryButton, secondaryButton } from "../components/styles.ts";

const TOTALS = [
  { method: "efectivo", label: "Efectivo" },
  { method: "transferencia", label: "Transferencia" },
  { method: "tarjeta", label: "Tarjeta" },
] as const;

type State = { summary: SessionSummary | null; retiros: Retiro[] };

// "2026-12-05" → "05/12/2026"
const formatBusinessDate = (date: string) => date.split("-").reverse().join("/");

export function CashScreen() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"retiro" | "close" | null>(null);

  const load = useCallback(async () => {
    const current = await window.nonna.invoke("session:current", null);
    if (!current.ok) {
      setError(current.error.message);
      return;
    }
    let retiros: Retiro[] = [];
    if (current.data) {
      const sessionId = current.data.session.id;
      const list = await window.nonna.invoke("retiro:list", { sessionId });
      if (!list.ok) {
        setError(list.error.message);
        return;
      }
      retiros = list.data;
    }
    setError(null);
    setState({ summary: current.data, retiros });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function done() {
    setDialog(null);
    void load();
  }

  const summary = state?.summary;

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-title font-semibold">Caja</h2>
      {error ? (
        <div role="alert" className="flex items-center gap-3 text-body text-destructive">
          {error}
          <button type="button" onClick={() => void load()} className={secondaryButton}>
            Reintentar
          </button>
        </div>
      ) : null}
      {state === null && !error ? <p className="text-body text-fg-muted">Cargando…</p> : null}
      {state && !summary ? <OpenCashForm onOpened={() => void load()} /> : null}
      {state && summary ? (
        <>
          <p className="text-body">
            <strong className="text-success">Caja abierta</strong> · Fecha{" "}
            {formatBusinessDate(summary.session.businessDate)} · Fondo{" "}
            {formatCents(summary.session.openingCents)}
          </p>
          <dl className="grid gap-3 sm:grid-cols-3">
            {TOTALS.map(({ method, label }) => (
              <div key={method} className="rounded-card border border-border bg-surface p-4">
                <dt className="text-small text-fg-muted">{label}</dt>
                <dd className="text-title font-semibold" data-testid={`total-${method}`}>
                  {formatCents(summary.byPayment[method])}
                </dd>
              </div>
            ))}
          </dl>
          <dl className="rounded-card border border-border bg-surface p-4">
            <dt className="text-small text-fg-muted">Efectivo esperado</dt>
            <dd className="text-display font-bold" data-testid="efectivo-esperado">
              {formatCents(summary.expectedCashCents)}
            </dd>
          </dl>
          <div className="flex gap-3">
            <button type="button" onClick={() => setDialog("retiro")} className={secondaryButton}>
              Retiro
            </button>
            <button type="button" onClick={() => setDialog("close")} className={primaryButton}>
              Cerrar caja
            </button>
          </div>
          <section aria-label="Retiros">
            <h3 className="mb-2 text-body font-semibold">Retiros</h3>
            {state.retiros.length === 0 ? (
              <p className="text-body text-fg-muted">No hay retiros</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {state.retiros.map((retiro) => (
                  <li
                    key={retiro.id}
                    className="flex gap-3 rounded-card border border-border bg-surface p-3 text-body"
                  >
                    <span className="text-fg-muted">{formatTime(retiro.createdAt)}</span>
                    <span className="grow">{retiro.reason}</span>
                    <span className="font-semibold text-price">
                      {formatCents(retiro.amountCents)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {dialog === "retiro" ? (
            <RetiroDialog onClose={() => setDialog(null)} onSaved={done} />
          ) : null}
          {dialog === "close" ? (
            <CloseCashDialog
              expectedCents={summary.expectedCashCents}
              onClose={() => setDialog(null)}
              onClosed={done}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
