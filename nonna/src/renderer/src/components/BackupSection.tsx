import { useCallback, useEffect, useState } from "react";
import { formatDateTime } from "../../../shared/dates.ts";
import type { BackupStatus } from "../../../shared/ipc.ts";
import { secondaryButton } from "./styles.ts";

export function BackupSection() {
  const [status, setStatus] = useState<BackupStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await window.nonna.invoke("backup:status", null);
    if (result.ok) setStatus(result.data);
    else setError(result.error.message);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function copyNow() {
    setBusy(true);
    const result = await window.nonna.invoke("backup:run", null);
    setBusy(false);
    if (result.ok) {
      setStatus(result.data);
      setError(null);
    } else {
      setError(result.error.message);
    }
  }

  async function openFolder() {
    const result = await window.nonna.invoke("backup:openFolder", null);
    if (!result.ok) setError(result.error.message);
    else if (!result.data.opened) setError("No se pudo abrir la carpeta");
  }

  return (
    <section
      aria-label="Copias de seguridad"
      className="rounded-card border border-border bg-surface p-4"
    >
      <h3 className="mb-3 text-body font-semibold">Copias de seguridad</h3>
      {status === null && !error ? <p className="text-body text-fg-muted">Cargando…</p> : null}
      {status ? (
        <div aria-live="polite" className="text-body">
          <p>
            Carpeta: <span data-testid="backup-dir">{status.dir}</span>
          </p>
          <p data-testid="backup-latest">
            Última copia:{" "}
            {status.latestAt
              ? `${status.latestFile} (${formatDateTime(status.latestAt)})`
              : "ninguna"}
          </p>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-body text-destructive">
          {error}
        </p>
      ) : null}
      <div className="mt-3 flex gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void copyNow()}
          className={secondaryButton}
        >
          Copiar ahora
        </button>
        <button type="button" onClick={() => void openFolder()} className={secondaryButton}>
          Abrir carpeta
        </button>
      </div>
    </section>
  );
}
