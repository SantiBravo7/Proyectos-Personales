import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, type AppProps } from "./App.tsx";
import {
  createSupabase,
  resolveAccess,
  signInWithGoogle,
  signOut,
  supabaseAccessProbe,
} from "./auth.ts";
import { createSupabaseSource } from "./data.ts";
import "./styles.css";

if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
  document.documentElement.classList.add("dark");
}

async function load(): Promise<AppProps> {
  if (__NONNA_MOCK__) {
    // Solo existe en la compilación `--mode mock`: la normal descarta esta rama y el módulo.
    const mock = await import("./mock.ts");
    const state = mock.mockState(window.location.search);
    const now = new Date();
    const lastSyncAt = new Date(now.getTime() - state.lastSyncAgeMs).toISOString();
    return {
      access: state.access,
      source: mock.createMockSource(now, lastSyncAt),
      onSignIn: () => undefined,
      onSignOut: () => window.location.assign("/?estado=sin-sesion"),
    };
  }
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (!url || !anonKey)
    return {
      access: "unconfigured",
      source: null,
      onSignIn: () => undefined,
      onSignOut: () => undefined,
    };
  const client = createSupabase(url, anonKey);
  return {
    access: await resolveAccess(supabaseAccessProbe(client)),
    source: createSupabaseSource(client),
    onSignIn: () => void signInWithGoogle(client),
    onSignOut: () => void signOut(client).then(() => window.location.reload()),
  };
}

const root = document.getElementById("root");
if (!root) throw new Error("No se encontró #root en index.html");

void load().then((props) =>
  createRoot(root).render(
    <StrictMode>
      <App {...props} />
    </StrictMode>,
  ),
);
