import { asc, count, eq, inArray, isNull, lte, min, or } from "drizzle-orm";
import { CLOUD_TABLES, type CloudTable, toCloudRow } from "../../shared/cloud.ts";
import type { Db } from "../db/client.ts";
import { outbox, settings } from "../db/schema.ts";

// Sincronización: lo local es la verdad. Cada cambio se encola en `outbox` dentro de su propia
// transacción; `flushOnce` lo sube por REST (upsert por id). Un fallo nunca lanza ni toca datos locales.

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Reader = Db | Tx;

const BATCH_SIZE = 500;
const TOKEN_MARGIN_MS = 60_000;
const BACKOFF_BASE_MS = 30_000;
const BACKOFF_MAX_MS = 1_800_000;

export const backoffMs = (attempts: number): number =>
  Math.min(BACKOFF_BASE_MS * 2 ** (attempts - 1), BACKOFF_MAX_MS);

export class SyncHttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "SyncHttpError";
    this.status = status;
  }
}

export type SyncTransport = {
  upsert(table: string, rows: object[], conflictKey: string): Promise<void>;
};

export type SyncStatus = {
  configured: boolean;
  online: boolean;
  pendingCount: number;
  lastSuccessAt: string | null;
  lastError: string | null;
  nextAttemptAt: string | null;
};

// --- settings ----------------------------------------------------------------------------------

export function getSetting(db: Reader, key: string): string | null {
  return db.select().from(settings).where(eq(settings.key, key)).get()?.value ?? null;
}

export function setSetting(db: Reader, key: string, value: string): void {
  db.insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } })
    .run();
}

function clearSetting(db: Reader, key: string): void {
  db.delete(settings).where(eq(settings.key, key)).run();
}

// --- outbox ------------------------------------------------------------------------------------

// Va DENTRO de la transacción del cambio: o se guardan los dos, o ninguno.
export function enqueue(tx: Tx, entity: CloudTable, row: Record<string, unknown>): void {
  tx.insert(outbox)
    .values({
      entity,
      entityId: String(row.id),
      payload: JSON.stringify(toCloudRow(entity, row)),
      createdAt: new Date().toISOString(),
    })
    .run();
}

export function getSyncStatus(db: Db): SyncStatus {
  const pending = db
    .select({ n: count(), next: min(outbox.nextAttemptAt) })
    .from(outbox)
    .get();
  const lastSuccessAt = getSetting(db, "sync.lastSuccessAt");
  const lastError = getSetting(db, "sync.lastError");
  const configured = getSetting(db, "cloud.url") !== null;
  return {
    configured,
    online: configured && lastSuccessAt !== null && lastError === null,
    pendingCount: pending?.n ?? 0,
    lastSuccessAt,
    lastError,
    nextAttemptAt: pending?.next ?? null,
  };
}

// --- transporte REST ---------------------------------------------------------------------------

type TransportConfig = {
  url: string;
  anonKey: string;
  email: string;
  password: string;
  fetchImpl?: typeof fetch;
};

// La PC usa una cuenta técnica con rol `device`: una clave service_role nunca se acepta.
function assertNotServiceRole(anonKey: string): void {
  const payload = anonKey.split(".")[1];
  if (!payload) return;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      role?: unknown;
    };
    if (claims.role === "service_role") {
      throw new Error("La clave pública no puede ser una clave de servicio");
    }
  } catch (error) {
    if (error instanceof SyntaxError) return;
    throw error;
  }
}

export function createRestTransport(config: TransportConfig): SyncTransport {
  assertNotServiceRole(config.anonKey);
  const fetchImpl = config.fetchImpl ?? fetch;
  const base = config.url.replace(/\/+$/, "");
  let token: { value: string; expiresAt: number } | null = null;

  async function login(): Promise<string> {
    const response = await fetchImpl(`${base}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: config.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email: config.email, password: config.password }),
    });
    if (!response.ok) {
      throw new SyncHttpError(response.status, `No se pudo iniciar sesión (${response.status})`);
    }
    const body = (await response.json()) as { access_token: string; expires_in: number };
    token = { value: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
    return body.access_token;
  }

  const currentToken = async () =>
    token && Date.now() < token.expiresAt - TOKEN_MARGIN_MS ? token.value : login();

  async function post(table: string, rows: object[], conflictKey: string, bearer: string) {
    return fetchImpl(`${base}/rest/v1/${table}?on_conflict=${conflictKey}`, {
      method: "POST",
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${bearer}`,
        "Content-Type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(rows),
    });
  }

  return {
    async upsert(table, rows, conflictKey) {
      let response = await post(table, rows, conflictKey, await currentToken());
      if (response.status === 401) {
        // Token vencido o revocado: uno nuevo y un solo reintento.
        token = null;
        response = await post(table, rows, conflictKey, await login());
      }
      if (!response.ok) {
        throw new SyncHttpError(response.status, `La nube respondió ${response.status}`);
      }
    },
  };
}

// --- envío -------------------------------------------------------------------------------------

type FlushArgs = {
  db: Db;
  transport: SyncTransport;
  now: Date;
  deviceId: string;
  appVersion: string;
};

export type FlushResult = { ok: boolean; sent: number; error: string | null };

export async function flushOnce({
  db,
  transport,
  now,
  deviceId,
  appVersion,
}: FlushArgs): Promise<FlushResult> {
  const nowIso = now.toISOString();
  const taken = db
    .select()
    .from(outbox)
    .where(or(isNull(outbox.nextAttemptAt), lte(outbox.nextAttemptAt, nowIso)))
    .orderBy(asc(outbox.id))
    .limit(BATCH_SIZE)
    .all();

  try {
    // Una fila por (entidad, id): la de mayor id trae el estado más reciente.
    const latest = new Map<string, (typeof taken)[number]>();
    for (const row of taken) latest.set(`${row.entity}\u0000${row.entityId}`, row);
    for (const table of CLOUD_TABLES) {
      const payloads = [...latest.values()]
        .filter((row) => row.entity === table)
        .map((row) => JSON.parse(row.payload) as object);
      if (payloads.length > 0) await transport.upsert(table, payloads, "id");
    }
    const total = db.select({ n: count() }).from(outbox).get()?.n ?? 0;
    await transport.upsert(
      "device_status",
      [
        {
          device_id: deviceId,
          last_sync_at: nowIso,
          app_version: appVersion,
          pending_count: total - taken.length,
        },
      ],
      "device_id",
    );
    db.transaction((tx) => {
      if (taken.length > 0) {
        tx.delete(outbox)
          .where(
            inArray(
              outbox.id,
              taken.map((row) => row.id),
            ),
          )
          .run();
      }
      setSetting(tx, "sync.lastSuccessAt", nowIso);
      clearSetting(tx, "sync.lastError");
    });
    return { ok: true, sent: latest.size, error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    db.transaction((tx) => {
      for (const row of taken) {
        const attempts = row.attempts + 1;
        tx.update(outbox)
          .set({
            attempts,
            lastError: message,
            nextAttemptAt: new Date(now.getTime() + backoffMs(attempts)).toISOString(),
          })
          .where(eq(outbox.id, row.id))
          .run();
      }
      setSetting(tx, "sync.lastError", message);
    });
    return { ok: false, sent: 0, error: message };
  }
}
