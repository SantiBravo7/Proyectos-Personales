import { type FormEvent, useState } from "react";
import { parsePesos } from "../../../shared/money.ts";
import { Field } from "./Field.tsx";
import { primaryButton } from "./styles.ts";

export function OpenCashForm({ onOpened }: { onOpened: () => void }) {
  const [opening, setOpening] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const openingCents = parsePesos(opening);
    if (openingCents === null) {
      setError("Monto inválido");
      return;
    }
    const result = await window.nonna.invoke("session:open", { openingCents });
    if (!result.ok) setError(result.error.message);
    // Se refresca también ante error: la caja puede haber cambiado de estado.
    onOpened();
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="flex max-w-md flex-col gap-3 rounded-card border border-border bg-surface p-4"
    >
      <p className="text-body">La caja está cerrada.</p>
      <Field label="Fondo inicial" value={opening} onChange={setOpening} inputMode="decimal" />
      <button type="submit" className={primaryButton}>
        Abrir caja
      </button>
      {error ? (
        <p role="alert" className="text-body text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}
