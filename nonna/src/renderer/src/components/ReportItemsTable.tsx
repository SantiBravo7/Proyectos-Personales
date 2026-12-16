import type { ReportItem } from "../../../shared/reports.ts";
import { formatCents } from "../../../shared/money.ts";

type Props = { title: string; items: ReportItem[] };

export function ReportItemsTable({ title, items }: Props) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title} className="rounded-card border border-border bg-surface p-4">
      <h3 className="mb-2 text-body font-semibold">{title}</h3>
      <table className="w-full text-body">
        <thead>
          <tr className="text-left text-small text-fg-muted">
            <th scope="col" className="font-normal">
              Ítem
            </th>
            <th scope="col" className="text-right font-normal">
              Cantidad
            </th>
            <th scope="col" className="text-right font-normal">
              Total
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.name} className="border-t border-border tabular-nums">
              <td className="py-2">{item.name}</td>
              <td className="text-right">{item.quantity}</td>
              <td className="text-right font-semibold text-price">
                {formatCents(item.totalCents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
