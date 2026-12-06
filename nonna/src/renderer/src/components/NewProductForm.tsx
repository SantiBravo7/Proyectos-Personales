import { type FormEvent, useState } from "react";
import type { MenuKind } from "../../../shared/ipc.ts";
import { parsePesos } from "../../../shared/money.ts";
import { inputClass, primaryButton } from "./styles.ts";

export function NewProductForm({ onCreated }: { onCreated: () => void }) {
  const [kind, setKind] = useState<MenuKind>("dish");
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const priceCents = parsePesos(price);
    if (priceCents === null) {
      setError("Precio inválido");
      return;
    }
    const result = await window.nonna.invoke("menu:create", { kind, name, priceCents });
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setError(null);
    setName("");
    setPrice("");
    onCreated();
  }

  return (
    <form
      aria-label="Nuevo producto"
      onSubmit={(event) => void submit(event)}
      className="rounded-card border border-border bg-surface p-4"
    >
      <h3 className="mb-3 text-body font-semibold">Nuevo producto</h3>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-small text-fg-muted">
          Tipo
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value as MenuKind)}
            className={inputClass}
          >
            <option value="dish">Plato</option>
            <option value="garnish">Guarnición</option>
            <option value="drink">Bebida</option>
          </select>
        </label>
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
          Agregar
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-body text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
