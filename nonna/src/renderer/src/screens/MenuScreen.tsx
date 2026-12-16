import { useCallback, useEffect, useState } from "react";
import type { MenuItem, MenuKind } from "../../../shared/ipc.ts";
import { type SortOrder, sortItems } from "../../../shared/sort.ts";
import { NewProductForm } from "../components/NewProductForm.tsx";
import { ProductRow } from "../components/ProductRow.tsx";
import { SortFilter } from "../components/SortFilter.tsx";
import { secondaryButton } from "../components/styles.ts";

const GROUPS: { kind: MenuKind; title: string }[] = [
  { kind: "dish", title: "Platos" },
  { kind: "garnish", title: "Guarniciones" },
  { kind: "drink", title: "Bebidas" },
];

export function MenuScreen() {
  const [items, setItems] = useState<MenuItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [onlyActive, setOnlyActive] = useState(true);
  const [order, setOrder] = useState<SortOrder>(null);

  const load = useCallback(async () => {
    const result = await window.nonna.invoke("menu:list", { includeInactive: true });
    if (result.ok) {
      setItems(result.data);
      setError(null);
    } else {
      setError(result.error.message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = (items ?? []).filter((item) => item.active || !onlyActive);
  const sorted = sortItems(visible, order);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-title font-semibold">Menú</h2>
      <NewProductForm onCreated={() => void load()} />
      <label className="flex min-h-12 items-center gap-3 text-body">
        <input
          type="checkbox"
          checked={onlyActive}
          onChange={(event) => setOnlyActive(event.target.checked)}
          className="size-6 accent-primary"
        />
        Solo activos
      </label>
      <SortFilter order={order} onChange={setOrder} />
      {error ? (
        <div role="alert" className="flex items-center gap-3 text-body text-destructive">
          {error}
          <button type="button" onClick={() => void load()} className={secondaryButton}>
            Reintentar
          </button>
        </div>
      ) : null}
      {items === null && !error ? <p className="text-body text-fg-muted">Cargando…</p> : null}
      {items?.length === 0 ? (
        <p className="text-body text-fg-muted">Todavía no cargaste productos</p>
      ) : null}
      {items && items.length > 0 && visible.length === 0 ? (
        <p className="text-body text-fg-muted">No hay productos activos</p>
      ) : null}
      {GROUPS.map(({ kind, title }) => {
        const group = sorted.filter((item) => item.kind === kind);
        return group.length === 0 ? null : (
          <section key={kind} aria-label={title}>
            <h3 className="mb-2 text-body font-semibold">{title}</h3>
            <ul className="flex flex-col gap-2">
              {group.map((item) => (
                <ProductRow key={item.id} item={item} onChanged={() => void load()} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
