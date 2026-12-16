import type { MenuItem } from "../../../shared/ipc.ts";
import { formatCents } from "../../../shared/money.ts";

type Props = { title: string; items: MenuItem[]; onPick: (item: MenuItem) => void };

export function ProductGrid({ title, items, onPick }: Props) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3 className="mb-2 text-body font-semibold">{title}</h3>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onPick(item)}
            className="flex min-h-24 flex-col items-start justify-between gap-1 rounded-card border border-border bg-surface p-3 text-left text-body"
          >
            <span className="font-semibold">{item.name}</span>
            <span className="font-semibold text-price">{formatCents(item.priceCents)}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
