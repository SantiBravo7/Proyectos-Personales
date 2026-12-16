import { nextOrder, type SortKey, type SortOrder } from "../../../shared/sort.ts";

type Props = { order: SortOrder; onChange: (order: SortOrder) => void };

const BUTTONS: { key: SortKey; label: string }[] = [
  { key: "precio", label: "Precio" },
  { key: "plato", label: "Plato" },
];

export function SortFilter({ order, onChange }: Props) {
  return (
    <fieldset aria-label="Filtrar" className="flex flex-wrap items-center gap-3">
      <span className="text-small font-semibold text-fg-muted">Filtrar</span>
      {BUTTONS.map(({ key, label }) => {
        const active = order?.key === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(nextOrder(order, key))}
            className={`min-h-14 rounded-control border px-6 text-body font-semibold transition-colors ${
              active
                ? "border-primary bg-primary text-primary-fg"
                : "border-border bg-surface text-fg"
            }`}
          >
            {label}
            {active && key === "precio" ? (
              <span aria-hidden="true" data-testid="sort-arrow">
                {order.dir === "desc" ? " ↓" : " ↑"}
              </span>
            ) : null}
          </button>
        );
      })}
    </fieldset>
  );
}
