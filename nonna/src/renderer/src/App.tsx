import { useCallback, useEffect, useState } from "react";
import { formatDateTime, isClockBehind } from "../../shared/dates.ts";
import { CashScreen } from "./screens/CashScreen.tsx";
import { HistoryScreen } from "./screens/HistoryScreen.tsx";
import { SettingsScreen } from "./screens/SettingsScreen.tsx";
import { ReportsScreen } from "./screens/ReportsScreen.tsx";
import { MenuScreen } from "./screens/MenuScreen.tsx";
import { SellScreen } from "./screens/SellScreen.tsx";

const SECTIONS = ["Vender", "Caja", "Historial", "Informes", "Menú", "Ajustes"] as const;
type Section = (typeof SECTIONS)[number];

export function App() {
  const [section, setSection] = useState<Section>("Vender");
  const [version, setVersion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const [clockBehind, setClockBehind] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);

  const refreshSync = useCallback(async () => {
    const result = await window.nonna.invoke("sync:status", null);
    if (result.ok) setLastSync(result.data.lastSuccessAt);
  }, []);

  useEffect(() => {
    void refreshSync();
    const timer = setInterval(() => void refreshSync(), 30_000);
    return () => clearInterval(timer);
  }, [refreshSync]);

  function toggleTheme() {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("nonna.theme", next ? "dark" : "light");
    setDark(next);
  }

  // Revisa el reloj contra la comanda más reciente cada vez que se cambia de sección.
  // biome-ignore lint/correctness/useExhaustiveDependencies: section es el disparador
  useEffect(() => {
    void window.nonna
      .invoke("comanda:list", {
        fromDate: null,
        toDate: null,
        query: "",
        paymentMethod: null,
        includeVoided: true,
        limit: 1,
        offset: 0,
      })
      .then((result) => {
        if (result.ok) {
          setClockBehind(isClockBehind(new Date(), result.data.items[0]?.createdAt ?? null));
        }
      });
  }, [section]);

  useEffect(() => {
    void window.nonna.invoke("app:version", null).then((result) => {
      if (result.ok) {
        setVersion(result.data.version);
      } else {
        setError(result.error.message);
      }
    });
  }, []);

  return (
    <div className="min-h-screen bg-background text-fg">
      <header className="flex flex-wrap items-center gap-6 border-b border-border bg-surface px-6 py-3">
        <div>
          <h1 className="text-title font-semibold">Nonna</h1>
          <p className="text-small text-fg-muted" data-testid="app-version">
            {version ? `Versión ${version}` : "Cargando…"}
          </p>
          <p className="text-small text-fg-muted" data-testid="last-sync">
            Última sincronización: {lastSync ? formatDateTime(lastSync) : "nunca"}
          </p>
        </div>
        <nav aria-label="Secciones" className="flex flex-wrap gap-2">
          {SECTIONS.map((name) => (
            <button
              key={name}
              type="button"
              aria-current={name === section ? "page" : undefined}
              onClick={() => setSection(name)}
              className={`min-h-12 rounded-control border px-4 text-body font-semibold transition-colors ${
                name === section
                  ? "border-primary bg-primary text-primary-fg"
                  : "border-border bg-surface text-fg"
              }`}
            >
              {name}
            </button>
          ))}
        </nav>
        {section === "Ajustes" ? null : (
          <button
            type="button"
            aria-pressed={dark}
            onClick={toggleTheme}
            className="ml-auto min-h-12 rounded-control border border-border bg-surface px-4 text-body font-semibold text-fg"
          >
            {dark ? "Modo claro" : "Modo oscuro"}
          </button>
        )}
      </header>
      <main className="mx-auto max-w-6xl p-6">
        {error ? (
          <p role="alert" className="text-body text-destructive">
            {error}
          </p>
        ) : null}
        {clockBehind ? (
          <p role="alert" className="mb-4 text-body font-semibold text-warning">
            La fecha u hora del equipo parece atrasada
          </p>
        ) : null}
        {section === "Vender" ? (
          <SellScreen onGoToCash={() => setSection("Caja")} />
        ) : section === "Menú" ? (
          <MenuScreen />
        ) : section === "Caja" ? (
          <CashScreen />
        ) : section === "Historial" ? (
          <HistoryScreen />
        ) : section === "Informes" ? (
          <ReportsScreen />
        ) : section === "Ajustes" ? (
          <SettingsScreen dark={dark} onToggleTheme={toggleTheme} onSyncChanged={refreshSync} />
        ) : (
          <>
            <h2 className="text-title font-semibold">{section}</h2>
            <p className="text-body text-fg-muted">Esta sección se completa más adelante.</p>
          </>
        )}
      </main>
    </div>
  );
}
