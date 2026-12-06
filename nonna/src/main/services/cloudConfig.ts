import { z } from "zod";
import { type CloudConfigView, fail, ok, type Result } from "../../shared/ipc.ts";
import type { Db } from "../db/client.ts";
import { getSetting, setSetting } from "./sync.ts";

// Configuración de la nube del equipo. La contraseña se guarda solo cifrada (safeStorage, que
// vive en Electron: acá entra como `SecretBox` para poder probar sin Electron).

export type SecretBox = {
  isAvailable(): Promise<boolean>;
  encrypt(text: string): Promise<Buffer>;
  decrypt(bytes: Buffer): Promise<string>;
};

export type TransportSettings = { url: string; anonKey: string; email: string; password: string };

// https en uso real; http solo hacia esta misma PC (pruebas con el servidor falso).
const LOCAL_URL = /^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/;
const urlSchema = z
  .string()
  .trim()
  .refine(
    (value) => LOCAL_URL.test(value) || (value.startsWith("https://") && URL.canParse(value)),
  );

const configSchema = z.object({
  url: urlSchema,
  anonKey: z.string().trim().min(1).max(2000),
  email: z.email().max(200),
  password: z.string().min(1).max(200),
});

export function getCloudConfig(db: Db): CloudConfigView {
  const url = getSetting(db, "cloud.url");
  return {
    configured: url !== null && getSetting(db, "cloud.passwordEnc") !== null,
    url: url ?? "",
    email: getSetting(db, "cloud.email") ?? "",
  };
}

export async function saveCloudConfig(
  db: Db,
  input: unknown,
  secrets: SecretBox,
): Promise<Result<CloudConfigView>> {
  const parsed = configSchema.safeParse(input);
  if (!parsed.success)
    return fail("VALIDATION", "Revisá la URL, la clave, el email y la contraseña");
  if (!(await secrets.isAvailable())) {
    return fail(
      "SECURE_STORAGE_UNAVAILABLE",
      "Este equipo no puede guardar contraseñas de forma segura",
    );
  }
  const { url, anonKey, email, password } = parsed.data;
  const encrypted = await secrets.encrypt(password);
  db.transaction((tx) => {
    setSetting(tx, "cloud.url", url.replace(/\/+$/, ""));
    setSetting(tx, "cloud.anonKey", anonKey);
    setSetting(tx, "cloud.email", email.toLowerCase());
    setSetting(tx, "cloud.passwordEnc", encrypted.toString("base64"));
  });
  return ok(getCloudConfig(db));
}

// null si la nube no está configurada.
export async function loadTransportSettings(
  db: Db,
  secrets: SecretBox,
): Promise<TransportSettings | null> {
  const url = getSetting(db, "cloud.url");
  const anonKey = getSetting(db, "cloud.anonKey");
  const email = getSetting(db, "cloud.email");
  const encrypted = getSetting(db, "cloud.passwordEnc");
  if (!url || !anonKey || !email || !encrypted) return null;
  const password = await secrets.decrypt(Buffer.from(encrypted, "base64"));
  return { url, anonKey, email, password };
}

export function getDeviceId(db: Db): string {
  const existing = getSetting(db, "device.id");
  if (existing) return existing;
  const id = crypto.randomUUID();
  setSetting(db, "device.id", id);
  return id;
}
