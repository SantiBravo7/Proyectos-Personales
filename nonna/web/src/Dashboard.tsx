import { useCallback, useEffect, useState } from "react";
import { businessDateOf, formatDateTime, formatTime } from "../../src/shared/dates.ts";
import type { Comanda } from "../../src/shared/ipc.ts";
import { formatCents } from "../../src/shared/money.ts";
import type { Report, ReportPeriod } from "../../src/shared/reports.ts";
import { type DashboardSource, isStale, loadReport } from "./data.ts";

type Props = { source: DashboardSource; onSignOut: () => void };

const TABS: { period: ReportPeriod; label: string; length: number }[] = [
  { period: "day", label: "Día", length: 10 },
  { period: "month", label: "Mes", length: 7 },
  { period: "year", label: "Año", length: 4 },
];
const INPUT_TYPE = { day: "date", month: "month", year: "number" } as const;
const METHODS = [
  { id: "efectivo", label: "Efectivo" },
  { id: "transferencia", label: "Transferencia" },
  { id: "tarjeta", label: "Tarjeta" },
] as const;
const KIND_LABEL = { dish: "Plato", garnish: "Guarnición", drink: "Bebida" } as const;

const keyFor = (length: number) => businessDateOf(new Date()).slice(0, length);
const button =
  "min-h-12 rounded-control border border-border bg-surface px-4 text-body font-semibold text-fg";
const card = "min-w-0 rounded-card border border-border bg-surface p-4";

type Data = { report: Report; comandas: Comanda[]; lastSyncAt: string | null };

export function Dashboard({ source, onSignOut }: Props) {
  const [period, setPeriod] = useState<ReportPeriod>("day");
  const [key, setKey] = useState(() => keyFor(10));
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [report, status, comandas] = await Promise.all([
        loadReport(source, period, key),
        source.deviceStatus(),
        period === "day" ? source.comandas(key) : Promise.resolve([]),
      ]);
      setData({ report, comandas, lastSyncAt: status.lastSyncAt });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron leer los datos");
    }
  }, [source, period, key]);

  useEffect(() => {
    void load();
  }, [load]);

  const stale = data ? isStale(data.lastSyncAt, new Date()) : false;
  const report = data?.report;

  return (
    <main className="mx-auto flex min-h-screen max-w-[60rem] flex-col gap-4 bg-background p-4 text-fg">
      <header className="flex flex-col gap-2">
        <h1 className="text-title font-semibold">Ventas</h1>
        {data ? (
          <p className="text-small text-fg-muted">
            Última sincronización: {data.lastSyncAt ? formatDateTime(data.lastSyncAt) : "nunca"}
            {stale ? (
              <strong className="ml-2 block font-semibold text-warning sm:inline">
                Los datos pueden estar desactualizados
              </strong>
            ) : null}
          </p>
        ) : null}
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} className={button}>
            Actualizar
          </button>
          <button type="button" onClick={onSignOut} className={button}>
            Salir
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <fieldset aria-label="Período" className="m-0 flex min-w-0 gap-2 border-0 p-0">
          {TABS.map((tab) => (
            <button
              key={tab.period}
              type="button"
              aria-pressed={tab.period === period}
              onClick={() => {
                setPeriod(tab.period);
                setKey(keyFor(tab.length));
                setData(null);
              }}
              className={`min-h-12 rounded-control border px-4 text-body font-semibold ${
                tab.period === period
                  ? "border-primary bg-primary text-primary-fg"
                  : "border-border bg-surface text-fg"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </fieldset>
        <label className="block min-w-0 text-small text-fg-muted">
          Período a consultar
          <input
            type={INPUT_TYPE[period]}
            value={key}
            onChange={(event) => setKey(event.target.value)}
            className="block min-h-12 w-full rounded-control border border-border bg-surface px-3 text-body text-fg"
          />
        </label>
      </div>

      {error ? (
        <p role="alert" className="text-body text-destructive">
          {error}
        </p>
      ) : null}
      {!data && !error ? <p className="text-body text-fg-muted">Cargando…</p> : null}

      {report ? (
        <>
          <section className={card} aria-label="Total">
            <p className="text-small text-fg-muted">Total</p>
            <p className="text-display font-bold tabular-nums" data-testid="report-total">
              {formatCents(report.totalCents)}
            </p>
            <p className="text-small text-fg-muted">{report.comandasCount} comandas</p>
          </section>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {METHODS.map(({ id, label }) => (
              <div key={id} className={card}>
                <dt className="text-small text-fg-muted">{label}</dt>
                <dd className="text-body font-semibold tabular-nums">
                  {formatCents(report.byPayment[id].totalCents)}
                </dd>
              </div>
            ))}
            <div className={card}>
              <dt className="text-small text-fg-muted">Retiros</dt>
              <dd className="text-body font-semibold tabular-nums">
                {formatCents(report.retiros.totalCents)}
              </dd>
            </div>
          </dl>

          <section className={card} aria-label="Ítems">
            <h2 className="mb-2 text-body font-semibold">Ítems vendidos</h2>
            {report.items.length === 0 ? (
              <p className="text-body text-fg-muted">Sin ventas en este período</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {report.items.map((item) => (
                  <li
                    key={`${item.kind}-${item.name}`}
                    className="flex gap-2 border-t border-border py-2 text-body tabular-nums first:border-t-0"
                  >
                    <span className="min-w-0 grow break-words">
                      {item.name}{" "}
                      <span className="text-small text-fg-muted">{KIND_LABEL[item.kind]}</span>
                    </span>
                    <span>{item.quantity}</span>
                    <span className="w-28 text-right">{formatCents(item.totalCents)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={card} aria-label="Cierres de caja">
            <h2 className="mb-2 text-body font-semibold">Cierres de caja</h2>
            {report.closings.length === 0 ? (
              <p className="text-body text-fg-muted">Sin cierres en este período</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {report.closings.map((closing) => (
                  <li key={closing.id} className="text-body tabular-nums">
                    {closing.businessDate} · Esperado {formatCents(closing.expectedCents ?? 0)} ·
                    Contado {formatCents(closing.countedCents ?? 0)} ·{" "}
                    <span className={(closing.differenceCents ?? 0) < 0 ? "text-destructive" : ""}>
                      Diferencia {formatCents(closing.differenceCents ?? 0)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {period === "day" ? (
            <section className={card} aria-label="Comandas">
              <h2 className="mb-2 text-body font-semibold">Comandas</h2>
              {data.comandas.length === 0 ? (
                <p className="text-body text-fg-muted">No hay comandas</p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {data.comandas.map((c) => (
                    <li
                      key={c.id}
                      className="flex flex-wrap gap-x-3 border-t border-border py-2 text-body first:border-t-0"
                    >
                      <span className="font-semibold">#{c.number}</span>
                      <span className="text-fg-muted">{formatTime(c.createdAt)}</span>
                      <span className="grow capitalize">{c.paymentMethod}</span>
                      {c.voidedAt ? (
                        <span className="font-semibold text-destructive">Anulada</span>
                      ) : null}
                      <span className={`tabular-nums ${c.voidedAt ? "line-through" : ""}`}>
                        {formatCents(c.totalCents)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </>
      ) : null}
    </main>
  );
}
