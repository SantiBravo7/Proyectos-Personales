import { type FormEvent, useState } from "react";
import type { MenuItem } from "../../../shared/ipc.ts";
import { formatCents, parsePesos } from "../../../shared/money.ts";
import { inputClass, primaryButton, secondaryButton } from "./styles.ts";

export function ProductRow({ item, onChanged }: { item: MenuItem; onChanged: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [error, setError] = useState<string | null>(null);

  function startEditing() {
    setName(item.name);
    setPrice(formatCents(item.priceCents));
    setError(null);
    setEditing(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const priceCents = parsePesos(price);
    if (priceCents === null) {
      setError("Precio inválido");
      return;
    }
    const { id, sortOrder } = item;
    const result = await window.nonna.invoke("menu:update", { id, name, priceCents, sortOrder });
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setError(null);
    setEditing(false);
    onChanged();
  }

  async function toggleActive() {
    const input = { id: item.id, active: !item.active };
    const result = await window.nonna.invoke("menu:setActive", input);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setError(null);
    onChanged();
  }

  return (
    <li className="rounded-card border border-border bg-surface p-3">
      {editing ? (
        <form onSubmit={(event) => void save(event)} className="flex flex-wrap items-end gap-3">
          <label className="grow text-small text-fg-muted">
            Nombre
            <input
              value={name}
              maxLength={60}
              onChange={(event) => setName(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="text-small text-fg-muted">
            Precio
            <input
              value={price}
              inputMode="decimal"
              onChange={(event) => setPrice(event.target.value)}
              className={inputClass}
            />
          </label>
          <button type="submit" className={primaryButton}>
            Guardar
          </button>
          <button type="button" onClick={() => setEditing(false)} className={secondaryButton}>
            Cancelar
          </button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <span className="grow text-body">{item.name}</span>
          {item.active ? null : (
            <span className="rounded-control border border-border px-2 text-small text-fg-muted">
              Inactivo
            </span>
          )}
          <span className="text-body font-semibold text-price">{formatCents(item.priceCents)}</span>
          <button type="button" onClick={startEditing} className={secondaryButton}>
            Editar
          </button>
          <button type="button" onClick={() => void toggleActive()} className={secondaryButton}>
            {item.active ? "Desactivar" : "Activar"}
          </button>
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-2 text-body text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  );
}
