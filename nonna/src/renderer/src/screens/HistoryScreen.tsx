import { useCallback, useEffect, useState } from "react";
import { businessDateOf, formatTime } from "../../../shared/dates.ts";
import type { Comanda, PaymentMethod } from "../../../shared/ipc.ts";
import { formatCents } from "../../../shared/money.ts";
import { ComandaDetailDialog, PAYMENT_LABELS } from "../components/ComandaDetailDialog.tsx";
import { inputClass, secondaryButton } from "../components/styles.ts";

const PAGE_SIZE = 50;

export function HistoryScreen() {
  const [today] = useState(() => businessDateOf(new Date()));
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [query, setQuery] = useState("");
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [items, setItems] = useState<Comanda[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Comanda | null>(null);

  const load = useCallback(
    async (offset: number) => {
      const result = await window.nonna.invoke("comanda:list", {
        fromDate: from || null,
        toDate: to || null,
        query: query.trim(),
        paymentMethod: method || null,
        includeVoided: true,
        limit: PAGE_SIZE,
        offset,
      });
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setError(null);
      setTotal(result.data.total);
      setItems((prev) =>
        offset === 0 || prev === null ? result.data.items : [...prev, ...result.data.items],
      );
    },
    [from, to, query, method],
  );

  useEffect(() => {
    void load(0);
  }, [load]);

  function voided() {
    setSelected(null);
    void load(0);
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-title font-semibold">Historial</h2>
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="block text-small text-fg-muted">
          Desde
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block text-small text-fg-muted">
          Hasta
          <input
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block text-small text-fg-muted">
          Buscar
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block text-small text-fg-muted">
          Medio de pago
          <select
            value={method}
            onChange={(event) => setMethod(event.target.value as PaymentMethod | "")}
            className={inputClass}
          >
            <option value="">Todos</option>
            {Object.entries(PAYMENT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error ? (
        <div role="alert" className="flex items-center gap-3 text-body text-destructive">
          {error}
          <button type="button" onClick={() => void load(0)} className={secondaryButton}>
            Reintentar
          </button>
        </div>
      ) : null}
      {items === null && !error ? <p className="text-body text-fg-muted">Cargando…</p> : null}
      {items?.length === 0 ? (
        <p className="text-body text-fg-muted">No hay comandas en este período</p>
      ) : null}
      <ul className="flex flex-col gap-2">
        {items?.map((comanda) => (
          <li key={comanda.id}>
            <button
              type="button"
              onClick={() => setSelected(comanda)}
              className="flex min-h-14 w-full items-center gap-4 rounded-card border border-border bg-surface px-4 text-left text-body"
            >
              <span className="font-semibold">#{comanda.number}</span>
              <span className="text-fg-muted">{formatTime(comanda.createdAt)}</span>
              <span className="grow">{PAYMENT_LABELS[comanda.paymentMethod]}</span>
              {comanda.voidedAt ? (
                <span className="font-semibold text-destructive">Anulada</span>
              ) : null}
              <span className={comanda.voidedAt ? "line-through" : "font-semibold text-price"}>
                {formatCents(comanda.totalCents)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {items && items.length < total ? (
        <button type="button" onClick={() => void load(items.length)} className={secondaryButton}>
          Ver más
        </button>
      ) : null}
      {selected ? (
        <ComandaDetailDialog
          comanda={selected}
          onClose={() => setSelected(null)}
          onVoided={voided}
        />
      ) : null}
    </div>
  );
}
