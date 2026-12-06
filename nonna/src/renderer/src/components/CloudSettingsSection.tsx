import { type FormEvent, useCallback, useEffect, useState } from "react";
import { formatDateTime } from "../../../shared/dates.ts";
import type { SyncStatus } from "../../../shared/ipc.ts";
import { Field } from "./Field.tsx";
import { primaryButton, secondaryButton } from "./styles.ts";

type Props = { onChanged: () => unknown };

export function CloudSettingsSection({ onChanged }: Props) {
  const [url, setUrl] = useState("");
  const [anonKey, setAnonKey] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const result = await window.nonna.invoke("sync:status", null);
    if (result.ok) setStatus(result.data);
    else setError(result.error.message);
    onChanged();
  }, [onChanged]);

  useEffect(() => {
    void window.nonna.invoke("cloud:getConfig", null).then((result) => {
      if (result.ok) {
        setUrl(result.data.url);
        setEmail(result.data.email);
      }
    });
    void refresh();
  }, [refresh]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await window.nonna.invoke("cloud:setConfig", { url, anonKey, email, password });
    setBusy(false);
    if (!result.ok) {
      setError(result.error.message);
      setNotice(null);
      return;
    }
    setError(null);
    setNotice("Datos de la nube guardados");
    setPassword("");
    setAnonKey("");
    await refresh();
  }

  async function syncNow() {
    setBusy(true);
    const result = await window.nonna.invoke("sync:run", null);
    setBusy(false);
    if (result.ok) {
      setStatus(result.data);
      setError(null);
      onChanged();
    } else {
      setError(result.error.message);
    }
  }

  return (
    <section aria-label="Nube" className="rounded-card border border-border bg-surface p-4">
      <h3 className="mb-3 text-body font-semibold">Nube</h3>
      <form onSubmit={(event) => void save(event)} className="flex max-w-xl flex-col gap-3">
        <Field label="URL del proyecto" value={url} onChange={setUrl} />
        <Field label="Clave pública" value={anonKey} onChange={setAnonKey} />
        <Field label="Email de la cuenta del equipo" value={email} onChange={setEmail} />
        <label className="block text-small text-fg-muted">
          Contraseña de la cuenta del equipo
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="min-h-14 w-full rounded-control border border-border bg-surface px-4 text-body text-fg"
          />
        </label>
        <button type="submit" disabled={busy} className={primaryButton}>
          Guardar
        </button>
      </form>
      <div aria-live="polite" className="mt-3 text-body">
        {notice ? <p className="text-success">{notice}</p> : null}
        {status ? (
          <>
            <p>Pendientes: {status.pendingCount}</p>
            <p>
              Última sincronización:{" "}
              {status.lastSuccessAt ? formatDateTime(status.lastSuccessAt) : "nunca"}
            </p>
            {status.lastError ? (
              <p className="text-fg-muted">Último error: {status.lastError}</p>
            ) : null}
          </>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-body text-destructive">
          {error}
        </p>
      ) : null}
      <button
        type="button"
        disabled={busy || !status?.configured}
        onClick={() => void syncNow()}
        className={`${secondaryButton} mt-3`}
      >
        Sincronizar ahora
      </button>
    </section>
  );
}
