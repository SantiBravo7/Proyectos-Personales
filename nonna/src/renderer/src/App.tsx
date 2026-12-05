import { useEffect, useState } from "react";

export function App() {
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
    <main className="min-h-screen bg-background p-8 text-fg">
      <h1 className="text-display font-bold">Nonna</h1>
      <p className="text-body text-fg-muted" data-testid="app-version">
        {version ? `Versión ${version}` : "Cargando…"}
      </p>
      {error ? (
        <p role="alert" className="text-body text-destructive">
          {error}
        </p>
      ) : null}
    </main>
  );
}
