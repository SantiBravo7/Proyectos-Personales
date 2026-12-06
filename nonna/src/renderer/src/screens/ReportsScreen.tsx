import { useCallback, useEffect, useState } from "react";
import { businessDateOf } from "../../../shared/dates.ts";
import { formatCents } from "../../../shared/money.ts";
import type { Report, ReportPeriod } from "../../../shared/reports.ts";
import { ReportItemsTable } from "../components/ReportItemsTable.tsx";
import { inputClass, secondaryButton } from "../components/styles.ts";

const TABS: { period: ReportPeriod; label: string; length: number }[] = [
  { period: "day", label: "Día", length: 10 },
  { period: "month", label: "Mes", length: 7 },
  { period: "year", label: "Año", length: 4 },
];
const INPUT_TYPE = { day: "date", month: "month", year: "number" } as const;

const keyFor = (length: number) => businessDateOf(new Date()).slice(0, length);

export function ReportsScreen() {
  const [period, setPeriod] = useState<ReportPeriod>("day");
  const [key, setKey] = useState(() => keyFor(10));
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await window.nonna.invoke("report:get", { period, key });
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setError(null);
    setReport(result.data);
  }, [period, key]);

  useEffect(() => {
    void load();
  }, [load]);

  function selectTab(next: (typeof TABS)[number]) {
    setPeriod(next.period);
    setKey(keyFor(next.length));
    setReport(null);
  }

  const cards = report
    ? [
        { label: "Efectivo", id: "efectivo", cents: report.byPayment.efectivo.totalCents },
        {
          label: "Transferencia",
          id: "transferencia",
          cents: report.byPayment.transferencia.totalCents,
        },
        { label: "Tarjeta", id: "tarjeta", cents: report.byPayment.tarjeta.totalCents },
        { label: "Retiros", id: "retiros", cents: report.retiros.totalCents },
      ]
    : [];

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-title font-semibold">Informes</h2>
      <div className="flex flex-wrap items-end gap-3">
        <fieldset aria-label="Período" className="m-0 flex min-w-0 gap-2 border-0 p-0">
          {TABS.map((tab) => (
            <button
              key={tab.period}
              type="button"
              aria-pressed={tab.period === period}
              onClick={() => selectTab(tab)}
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
        <label className="block text-small text-fg-muted">
          {TABS.find((tab) => tab.period === period)?.label} a consultar
          <input
            type={INPUT_TYPE[period]}
            value={key}
            onChange={(event) => setKey(event.target.value)}
            className={inputClass}
          />
        </label>
      </div>
      {error ? (
        <div role="alert" className="flex items-center gap-3 text-body text-destructive">
          {error}
          <button type="button" onClick={() => void load()} className={secondaryButton}>
            Reintentar
          </button>
        </div>
      ) : null}
      {report === null && !error ? <p className="text-body text-fg-muted">Cargando…</p> : null}
      {report && report.comandasCount === 0 ? (
        <p className="text-body text-fg-muted">Sin ventas en este período</p>
      ) : null}
      {report && report.comandasCount > 0 ? (
        <>
          <dl className="rounded-card border border-border bg-surface p-4">
            <dt className="text-small text-fg-muted">Total</dt>
            <dd className="text-display font-bold tabular-nums" data-testid="report-total">
              {formatCents(report.totalCents)}
            </dd>
            <dd className="text-small text-fg-muted">{report.comandasCount} comandas</dd>
          </dl>
          <dl className="grid gap-3 sm:grid-cols-4">
            {cards.map((card) => (
              <div key={card.id} className="rounded-card border border-border bg-surface p-4">
                <dt className="text-small text-fg-muted">{card.label}</dt>
                <dd
                  className="text-title font-semibold tabular-nums"
                  data-testid={`report-${card.id}`}
                >
                  {formatCents(card.cents)}
                </dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-3 lg:grid-cols-3">
            <ReportItemsTable
              title="Platos"
              items={report.items.filter((item) => item.kind === "dish")}
            />
            <ReportItemsTable
              title="Guarniciones"
              items={report.items.filter((item) => item.kind === "garnish")}
            />
            <ReportItemsTable
              title="Bebidas"
              items={report.items.filter((item) => item.kind === "drink")}
            />
          </div>
        </>
      ) : null}
      {report && report.closings.length > 0 ? (
        <section aria-label="Cierres de caja">
          <h3 className="mb-2 text-body font-semibold">Cierres de caja</h3>
          <ul className="flex flex-col gap-2">
            {report.closings.map((closing) => (
              <li
                key={closing.id}
                className="flex flex-wrap gap-4 rounded-card border border-border bg-surface p-3 text-body tabular-nums"
              >
                <span className="text-fg-muted">{closing.businessDate}</span>
                <span>Esperado {formatCents(closing.expectedCents ?? 0)}</span>
                <span>Contado {formatCents(closing.countedCents ?? 0)}</span>
                <span
                  className={
                    (closing.differenceCents ?? 0) < 0 ? "font-semibold text-destructive" : ""
                  }
                >
                  Diferencia {formatCents(closing.differenceCents ?? 0)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
