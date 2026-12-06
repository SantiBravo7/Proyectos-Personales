import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Acceso al tablero: Google + la lista `allowed_identities` de la nube. Solo clave pública.

export function createSupabase(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "pkce",
    },
  });
}

export async function signInWithGoogle(client: SupabaseClient): Promise<void> {
  const { error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin },
  });
  if (error) throw new Error(error.message);
}

export async function signOut(client: SupabaseClient): Promise<void> {
  await client.auth.signOut();
}

export type AccessProbe = { getSession(): Promise<boolean>; role(): Promise<string | null> };
export type Access = "signed-out" | "owner" | "denied";

export async function resolveAccess(probe: AccessProbe): Promise<Access> {
  if (!(await probe.getSession())) return "signed-out";
  return (await probe.role()) === "owner" ? "owner" : "denied";
}

// Adaptador real: sesión de Supabase Auth y el rol que devuelve `nonna_role()` en la nube.
export function supabaseAccessProbe(client: SupabaseClient): AccessProbe {
  return {
    getSession: async () => (await client.auth.getSession()).data.session !== null,
    role: async () => {
      const { data, error } = await client.rpc("nonna_role");
      return error || typeof data !== "string" ? null : data;
    },
  };
}
