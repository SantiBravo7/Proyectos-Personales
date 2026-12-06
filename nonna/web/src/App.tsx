import type { Access } from "./auth.ts";
import type { DashboardSource } from "./data.ts";
import { Dashboard } from "./Dashboard.tsx";

export type AppProps = {
  access: Access | "unconfigured";
  source: DashboardSource | null;
  onSignIn: () => void;
  onSignOut: () => void;
};

const buttonClass =
  "min-h-12 rounded-control bg-primary px-6 text-body font-semibold text-primary-fg";

export function App({ access, source, onSignIn, onSignOut }: AppProps) {
  if (access === "owner" && source) return <Dashboard source={source} onSignOut={onSignOut} />;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-start justify-center gap-4 bg-background p-6 text-fg">
      <h1 className="text-title font-semibold">Nonna</h1>
      {access === "unconfigured" ? (
        <p role="alert" className="text-body text-destructive">
          Falta configurar la conexión
        </p>
      ) : null}
      {access === "signed-out" ? (
        <button type="button" onClick={onSignIn} className={buttonClass}>
          Entrar con Google
        </button>
      ) : null}
      {access === "denied" ? (
        <>
          <p role="alert" className="text-body text-destructive">
            Esta cuenta no tiene acceso
          </p>
          <button type="button" onClick={onSignOut} className={buttonClass}>
            Salir
          </button>
        </>
      ) : null}
    </main>
  );
}
