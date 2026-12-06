import { useEffect, useState } from "react";
import { CashScreen } from "./screens/CashScreen.tsx";
import { HistoryScreen } from "./screens/HistoryScreen.tsx";
import { MenuScreen } from "./screens/MenuScreen.tsx";
import { SellScreen } from "./screens/SellScreen.tsx";

const SECTIONS = ["Vender", "Caja", "Historial", "Informes", "Menú", "Ajustes"] as const;
type Section = (typeof SECTIONS)[number];

export function App() {
  const [section, setSection] = useState<Section>("Vender");
  const [version, setVersion] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      </header>
      <main className="mx-auto max-w-6xl p-6">
        {error ? (
          <p role="alert" className="text-body text-destructive">
            {error}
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
