# Epic 01: Base y ventas

> Al terminar existe la app Electron empaquetable con base SQLite local, contrato IPC tipado y los
> servicios de menú, caja y comandas probados — todo lo que el mostrador necesita por debajo de la UI.

| | |
|---|---|
| **Epic id** | `01-base-y-ventas` |
| **Tasks** | `E1-T1` … `E1-T6` |
| **Depends on** | nada — se empieza acá (después de §10 Bootstrap) |
| **Unlocks** | `02-mostrador-y-respaldo`, `03-nube-y-entrega` |
| **Parallel with** | ninguno (todas las épicas siguientes editan `src/shared/ipc.ts` y `src/main/ipc.ts`) |

No hace falta ningún otro archivo para completar esta épica. Todo lo de abajo se repite a propósito.

---

## Stack

Electron 45.6.1 (trae Node 24.23.0) · React 19 · TypeScript ~6.0.3 · Vite 8 + electron-vite 6 ·
Tailwind 4 · SQLite con better-sqlite3 13 + Drizzle ORM 0.45 (drizzle-kit 0.31) · zod 4 · Vitest 5 +
Playwright 1.65 · Biome 2.6 · electron-builder 26 (NSIS x64, sin firma).
Gestor: `pnpm` (12.x; el campo `packageManager` fija 12.26.0; **no hay corepack**). Runtime fijado en
`.nvmrc` (`24`). Las versiones están en `pnpm-lock.yaml` — leerlo, nunca adivinar.

| Tarea | Comando |
|---|---|
| App en desarrollo | `pnpm dev` |
| Typecheck | `pnpm typecheck` |
| Lint | `pnpm lint` (falla también con advertencias) |
| Formato | `pnpm format` |
| Prueba (un archivo) | `pnpm test tests/unit/menu.test.ts` |
| Compilar | `pnpm build` → `out/main/index.js`, `out/preload/index.cjs`, `out/renderer/index.html` |
| Smoke | `rm -f .tmp/smoke/smoke.txt` y luego `pnpm smoke` y `grep -q "^NONNA_SMOKE_OK .*ui=ok" .tmp/smoke/smoke.txt` |
| Empaquetar sin instalador | `pnpm pack:dir` → `release/win-unpacked/Nonna.exe` |
| Migración local | `pnpm db:generate` |
| Servicios locales | ninguno: SQLite es un archivo; no hay Docker ni base remota en esta épica |

**Gate:** `pnpm typecheck && pnpm lint && pnpm test` pasa antes de marcar cualquier tarea como hecha.

Todos los comandos se corren desde la raíz del proyecto `nonna/` en Git Bash. Ninguna tarea necesita
cuentas, secretos ni internet (salvo lo que §10 Bootstrap ya descargó).

## Subárbol de directorios

Solo lo que esta épica toca:

```
nonna/
  package.json  electron.vite.config.ts  drizzle.config.ts  electron-builder.yml   # ya existen (workspace), solo lectura
  tsconfig.json  biome.json  vitest.config.ts  playwright.config.ts                 # ya existen, solo lectura
  drizzle/                     # NUEVO (E1-T2) — lo genera `pnpm db:generate`; nunca se edita a mano
  src/
    shared/
      ipc.ts                   # NUEVO (E1-T1) — contrato IPC; crece en E1-T3, E1-T5, E1-T6
      dates.ts                 # NUEVO (E1-T5) — fecha comercial, rangos, reloj, formato
      cart.ts                  # NUEVO (E1-T6) — precios de línea y carrito
    main/
      index.ts                 # NUEVO (E1-T1) — ventana, smoke; editado en E1-T2 y E1-T3
      ipc.ts                   # NUEVO (E1-T3) — mapa IpcHandlers; crece en E1-T5, E1-T6
      db/schema.ts             # NUEVO (E1-T2) — esquema Drizzle, única fuente
      db/client.ts             # NUEVO (E1-T2) — openDatabase
      services/menu.ts         # NUEVO (E1-T3)
      services/cash.ts         # NUEVO (E1-T5)
      services/comandas.ts     # NUEVO (E1-T6)
    preload/index.ts           # NUEVO (E1-T1) — contextBridge
    renderer/
      index.html  src/main.tsx  src/theme.css  src/styles.css   # ya existen (workspace), solo lectura
      src/App.tsx              # NUEVO (E1-T1)
  tests/
    setup.ts                   # ya existe — fija TZ=America/Argentina/Buenos_Aires
    unit/ipc-contract.test.ts  # E1-T1 — canales únicos, sobre Result
    unit/db.test.ts            # E1-T2 — columnas reales = esquema, WAL, FK
    unit/menu.test.ts          # E1-T3
    unit/cash.test.ts          # E1-T5
    unit/comandas.test.ts      # E1-T6
```

Fuera de este subárbol no hay nada que tocar. Si una tarea parece exigir editar un archivo no listado,
parar y reportar: significa que el límite de la épica está mal.

## Modelo de datos tocado acá

Dinero en centavos enteros. Fechas/hora en texto ISO 8601 UTC. `business_date` = `YYYY-MM-DD`, la
fecha local del equipo en que se abrió la sesión de caja.

| Entidad | Campos | Notas |
|---|---|---|
| `menu_items` | `id` text PK, `kind` (`dish`/`garnish`/`drink`), `name`, `name_key`, `price_cents` ≥ 0, `active` bool default 1, `sort_order` default 0, `created_at`, `updated_at` | único (`kind`, `name_key`); `name_key = lower(trim(name))`; nunca se borra, se desactiva |
| `cash_sessions` | `id`, `business_date`, `opened_at`, `opening_cents` ≥ 0, `closed_at` (null = abierta), `cash_sales_cents`, `retiros_cents`, `expected_cents`, `counted_cents`, `difference_cents` (null hasta el cierre), `updated_at` | índices `business_date`, `closed_at`; una sola abierta |
| `comandas` | `id`, `session_id` FK restrict, `number`, `business_date`, `created_at`, `payment_method` (`efectivo`/`transferencia`/`tarjeta`), `total_cents` ≥ 0, `voided_at`, `void_reason`, `updated_at` | único (`session_id`, `number`); índices `business_date`, `created_at` |
| `comanda_lines` | `id`, `comanda_id` FK, `position`, `item_id` FK, `item_kind` (`dish`/`drink`), `item_name`, `item_unit_cents`, `garnish_id` FK null, `garnish_name` null, `garnish_unit_cents` default 0, `quantity` 1..99, `line_total_cents` | foto de nombre y precio; índice `comanda_id` |
| `retiros` | `id`, `session_id` FK, `business_date`, `created_at`, `amount_cents` > 0, `reason` 1..200, `updated_at` | siempre efectivo; índice `session_id` |
| `settings` | `key` PK, `value` | claves `device.id`, `cloud.*`, `sync.*` (las usa la épica 03) |
| `outbox` | `id` integer autoincrement, `entity`, `entity_id`, `payload`, `created_at`, `attempts` default 0, `last_error`, `next_attempt_at` | índice `next_attempt_at`; lo llena la épica 03 |

**Reglas de caja** (las implementan E1-T5 y E1-T6):
1. Vender exige caja abierta (`NO_OPEN_SESSION`).
2. Una sola sesión abierta (`SESSION_ALREADY_OPEN`).
3. Todo lo de una sesión (comandas, retiros, cierre) cuenta en el `business_date` de la apertura, aunque cruce la medianoche.
4. Solo se anulan comandas de la sesión abierta (`SESSION_CLOSED`); anular conserva la fila con `voided_at`.
5. Retiro: monto > 0, motivo 1..200 recortado, nunca mayor que el efectivo esperado actual (`INSUFFICIENT_CASH`).
6. Esperado = fondo + efectivo no anulado − retiros. Diferencia = contado − esperado.
7. El main lee el precio vigente al crear la comanda y lo copia en la línea.
8. Reloj: si la hora actual es más de 5 minutos anterior a la última comanda, `isClockBehind` es `true`.

## Contratos

**Consumidos** — ya existen, no reconstruir:

| De | Interfaz | Garantía |
|---|---|---|
| workspace (§10 Bootstrap) | `src/renderer/src/main.tsx` | importa `{ App }` de `./App.tsx` y `./styles.css`; aplica `dark` si `localStorage["nonna.theme"] === "dark"` |
| workspace | `electron.vite.config.ts` | main ESM `out/main/index.js` (`better-sqlite3` externo), preload CJS `out/preload/index.cjs`, renderer `out/renderer/index.html` |
| workspace | `tests/setup.ts` | `process.env.TZ = "America/Argentina/Buenos_Aires"` en cada prueba unitaria |
| workspace | `electron-builder.yml` | copia `drizzle/` a `resources/drizzle`; `release/win-unpacked/Nonna.exe` |

**Producidos** — las épicas 02 y 03 dependen exactamente de estas firmas:

| Export | Firma | Usado por |
|---|---|---|
| `src/shared/ipc.ts` → `Result`, `ok`, `fail` | `Result<T> = { ok: true; data: T } \| { ok: false; error: { code: ErrorCode; message: string } }` | todas |
| `src/shared/ipc.ts` → `IpcContract`, `IPC_CHANNELS`, `IpcHandlers`, `NonnaBridge` | ver E1-T1 | 02, 03 |
| `src/shared/ipc.ts` → tipos de dominio | `MenuItem`, `CashSession`, `SessionSummary`, `Retiro`, `ComandaLine`, `Comanda`, `ComandaQuery` (abajo) | 02, 03 |
| `src/main/db/client.ts` → `openDatabase` | `(file: string, migrationsFolder: string) => DbHandle`; `DbHandle = { db: Db; sqlite: Database.Database; close(): void }` | 02, 03, pruebas |
| `src/main/db/schema.ts` | `menuItems`, `cashSessions`, `comandas`, `comandaLines`, `retiros`, `settings`, `outbox` | 02, 03 |
| `src/main/ipc.ts` → `registerIpc` | `(deps: { db: Db; version: string }) => void` | 02, 03 |
| `src/main/services/menu.ts` | `listMenu(db, input)`, `createMenuItem(db, input, now)`, `updateMenuItem(db, input, now)`, `setMenuItemActive(db, input, now)` → `Result<…>` | 02 (pruebas de informes) |
| `src/main/services/cash.ts` | `getCurrentSession(db)`, `openSession(db, input, now)`, `closeSession(db, input, now)`, `listSessions(db, input)`, `createRetiro(db, input, now)`, `listRetiros(db, input)` | 02, 03 (edita) |
| `src/main/services/comandas.ts` | `createComanda(db, input, now)`, `voidComanda(db, input, now)`, `listComandas(db, input)`, `getComanda(db, input)` | 02, 03 (edita) |
| `src/shared/dates.ts` | `businessDateOf(d)`, `rangeFor(period, key)`, `isClockBehind(now, latestIso)`, `formatDateTime(iso)`, `formatTime(iso)` | 02, 03 |
| `src/shared/cart.ts` | `lineTotalCents`, `cartTotalCents`, `addToCart`, `changeQuantity`, `removeLine` | 02 |

Tipos de dominio (se agregan a `src/shared/ipc.ts` en la tarea indicada):

```ts
// E1-T3
export type MenuItem = { id: string; kind: MenuKind; name: string; priceCents: number; active: boolean; sortOrder: number; createdAt: string; updatedAt: string };
// E1-T5
export type CashSession = { id: string; businessDate: string; openedAt: string; openingCents: number; closedAt: string | null; cashSalesCents: number | null; retirosCents: number | null; expectedCents: number | null; countedCents: number | null; differenceCents: number | null };
export type SessionSummary = { session: CashSession; byPayment: Record<PaymentMethod, number>; retirosCents: number; expectedCashCents: number; comandasCount: number };
export type Retiro = { id: string; sessionId: string; businessDate: string; createdAt: string; amountCents: number; reason: string };
// E1-T6
export type ComandaLine = { id: string; position: number; itemId: string; itemKind: "dish" | "drink"; itemName: string; itemUnitCents: number; garnishId: string | null; garnishName: string | null; garnishUnitCents: number; quantity: number; lineTotalCents: number };
export type Comanda = { id: string; sessionId: string; number: number; businessDate: string; createdAt: string; paymentMethod: PaymentMethod; totalCents: number; voidedAt: string | null; voidReason: string | null; sessionClosed: boolean; lines: ComandaLine[] };
export type ComandaQuery = { fromDate: string | null; toDate: string | null; query: string; paymentMethod: PaymentMethod | null; includeVoided: boolean; limit: number; offset: number };
```

Canales de esta épica (entrada → salida · errores):

| Canal | Entrada | Salida | Tarea | Errores |
|---|---|---|---|---|
| `app:version` | `null` | `{ version }` | E1-T1 | — |
| `menu:list` | `{ includeInactive }` | `MenuItem[]` (orden kind, sort_order, name) | E1-T3 | — |
| `menu:create` | `{ kind, name, priceCents }` | `MenuItem` | E1-T3 | VALIDATION, DUPLICATE_NAME |
| `menu:update` | `{ id, name, priceCents, sortOrder }` | `MenuItem` | E1-T3 | VALIDATION, NOT_FOUND, DUPLICATE_NAME |
| `menu:setActive` | `{ id, active }` | `MenuItem` | E1-T3 | NOT_FOUND |
| `session:current` | `null` | `SessionSummary \| null` | E1-T5 | — |
| `session:open` | `{ openingCents }` | `SessionSummary` | E1-T5 | VALIDATION, SESSION_ALREADY_OPEN |
| `session:close` | `{ countedCents }` | `CashSession` | E1-T5 | VALIDATION, NO_OPEN_SESSION |
| `session:list` | `{ limit }` | `CashSession[]` (recientes primero) | E1-T5 | — |
| `retiro:create` | `{ amountCents, reason }` | `Retiro` | E1-T5 | VALIDATION, NO_OPEN_SESSION, INSUFFICIENT_CASH |
| `retiro:list` | `{ sessionId }` | `Retiro[]` | E1-T5 | — |
| `comanda:create` | `{ paymentMethod, lines: { itemId, garnishId, quantity }[] }` | `Comanda` | E1-T6 | VALIDATION, NO_OPEN_SESSION, NOT_FOUND, INACTIVE_ITEM |
| `comanda:list` | `ComandaQuery` | `{ items: Comanda[]; total }` | E1-T6 | VALIDATION |
| `comanda:get` | `{ id }` | `Comanda` | E1-T6 | NOT_FOUND |
| `comanda:void` | `{ id, reason }` | `Comanda` | E1-T6 | NOT_FOUND, ALREADY_VOIDED, SESSION_CLOSED |

## Convenciones que muerden en esta área

- **Imports relativos con la extensión real** (`../shared/ipc.ts`, `./App.tsx`), sin alias ni barrels. `tsconfig.json` lo permite con `allowImportingTsExtensions` + `noEmit`; Vite, Vitest y drizzle-kit resuelven la ruta literal.
- **`src/main/services/**` nunca importa `electron`.** Reciben `db` y `now: Date` y validan `input: unknown` con zod; así Vitest los prueba sin Electron.
- **Ningún handler lanza hacia el renderer:** siempre `Result<T>`. Un error inesperado se convierte en `fail("INTERNAL", "Error inesperado")` en un único lugar.
- **El preload corre con sandbox** (CJS, sin `Buffer`, sin `fs`): solo `contextBridge` e `ipcRenderer`.
- **`drizzle/` lo escribe `pnpm db:generate`** con nombres que elige drizzle-kit. Nunca se crea ni edita un archivo ahí a mano; se hace referencia a "la migración que emite `pnpm db:generate`".
- **Fechas en pruebas:** `new Date(2026, 11, 5, 23, 30)` (componentes locales, TZ fijada por `tests/setup.ts`), pasadas como `now`. Nunca el reloj real.
- **IDs:** `crypto.randomUUID()` (global en Node 24). Timestamps: `now.toISOString()`.
- **Git:** el proyecto vive dentro de un repo padre con cambios ajenos sin commitear. Nunca `git init`, `git add -A` ni `git reset --hard`.

Reglas completas del proyecto: `CLAUDE.md`. Reglas por área: `.claude/rules/data-and-sync.md`,
`.claude/rules/tests.md`. Ambos están en la raíz del proyecto (los copió §10 Bootstrap desde
`blueprints/nonna/workspace/`).

---

## Tareas

En el mismo orden que `tasks.json`. Ese orden es el de construcción: de arriba hacia abajo, sin
reordenar por prioridad.

### `E1-T1` — Esqueleto Electron con IPC tipado y modo smoke

**Depends on:** nada · **Priority:** p0 — metadato para recortes de alcance, no un orden

Crear los cinco archivos con el contenido literal de abajo. El main es ESM (por eso `import.meta.url`
en vez de `__dirname`); el preload compila a CJS porque corre con sandbox. El modo `--smoke` escribe a un
archivo (la salida estándar de Electron no es confiable en Windows) y sale con `app.exit`. Para que
este primer paso ya pruebe la cadena entera, el smoke registra el IPC, carga el renderer compilado en
una ventana **oculta** con las mismas `webPreferences` (sandbox, preload) y ejecuta
`window.nonna.invoke('app:version', null)` en la página: solo si responde `{ ok: true }` escribe
`ui=ok`. Así un preload mal ubicado, un `window.nonna` ausente o un canal sin handler fallan acá, en
desarrollo (`pnpm smoke`) y en el empaquetado (`Nonna.exe --smoke`). No agregar lógica de negocio.

**Files**
- `src/shared/ipc.ts` — nuevo
- `src/preload/index.ts` — nuevo
- `src/main/index.ts` — nuevo
- `src/renderer/src/App.tsx` — nuevo
- `tests/unit/ipc-contract.test.ts` — nuevo

`src/shared/ipc.ts`:

```ts
// Contrato IPC entre renderer y main. Única fuente de canales, tipos y códigos de error.

export const PAYMENT_METHODS = ["efectivo", "transferencia", "tarjeta"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const MENU_KINDS = ["dish", "garnish", "drink"] as const;
export type MenuKind = (typeof MENU_KINDS)[number];

export type ErrorCode =
  | "VALIDATION"
  | "NOT_FOUND"
  | "NO_OPEN_SESSION"
  | "SESSION_ALREADY_OPEN"
  | "SESSION_CLOSED"
  | "INSUFFICIENT_CASH"
  | "ALREADY_VOIDED"
  | "DUPLICATE_NAME"
  | "INACTIVE_ITEM"
  | "SECURE_STORAGE_UNAVAILABLE"
  | "INTERNAL";

export type AppError = { code: ErrorCode; message: string };
export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError };

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function fail(code: ErrorCode, message: string): Result<never> {
  return { ok: false, error: { code, message } };
}

export type IpcContract = {
  "app:version": { input: null; output: { version: string } };
};

export type IpcChannel = keyof IpcContract;
export type IpcInput<C extends IpcChannel> = IpcContract[C]["input"];
export type IpcOutput<C extends IpcChannel> = IpcContract[C]["output"];

// Agregar cada canal nuevo acá Y en IpcContract. Si falta en esta lista, ALL_CHANNELS_LISTED no compila.
export const IPC_CHANNELS = ["app:version"] as const satisfies readonly IpcChannel[];

type MissingChannels = Exclude<IpcChannel, (typeof IPC_CHANNELS)[number]>;
export const ALL_CHANNELS_LISTED: [MissingChannels] extends [never] ? true : false = true;

export type IpcHandlers = {
  [C in IpcChannel]: (input: unknown) => Promise<Result<IpcOutput<C>>> | Result<IpcOutput<C>>;
};

export type NonnaBridge = {
  invoke<C extends IpcChannel>(channel: C, input: IpcInput<C>): Promise<Result<IpcOutput<C>>>;
};

declare global {
  interface Window {
    nonna: NonnaBridge;
  }
}
```

`src/preload/index.ts`:

```ts
import { contextBridge, ipcRenderer } from "electron";
import { fail, IPC_CHANNELS, type NonnaBridge } from "../shared/ipc.ts";

// Corre con sandbox: solo contextBridge e ipcRenderer. Reenvía únicamente canales del contrato.
const allowed = new Set<string>(IPC_CHANNELS);

const bridge: NonnaBridge = {
  invoke(channel, input) {
    if (!allowed.has(channel)) {
      return Promise.resolve(fail("VALIDATION", `Canal no permitido: ${String(channel)}`));
    }
    return ipcRenderer.invoke(channel, input);
  },
};

contextBridge.exposeInMainWorld("nonna", bridge);
```

`src/main/index.ts`:

```ts
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, ipcMain } from "electron";
import { fail, IPC_CHANNELS, type IpcHandlers, ok } from "../shared/ipc.ts";

const isSmoke = process.argv.includes("--smoke");
const smokeDir = join(process.cwd(), ".tmp", "smoke");

// NONNA_DATA_DIR: carpeta de datos alternativa (la usan las pruebas e2e). Debe fijarse antes de ready.
// En --smoke sin NONNA_DATA_DIR, los datos van a .tmp/smoke/userData: nunca a %APPDATA%\Nonna.
const dataDir = process.env.NONNA_DATA_DIR;
if (dataDir) {
  app.setPath("userData", dataDir);
} else if (isSmoke) {
  app.setPath("userData", join(smokeDir, "userData"));
}

const handlers: IpcHandlers = {
  "app:version": () => ok({ version: app.getVersion() }),
};

function registerIpc(): void {
  for (const channel of IPC_CHANNELS) {
    const handler = handlers[channel];
    ipcMain.handle(channel, async (_event, input: unknown) => {
      try {
        return await handler(input);
      } catch (error) {
        console.error(`[ipc] ${channel}`, error);
        return fail("INTERNAL", "Error inesperado");
      }
    });
  }
}

// Mismas webPreferences para la ventana real y para la ventana oculta del smoke.
function webPreferences(): Electron.WebPreferences {
  return {
    preload: fileURLToPath(new URL("../preload/index.cjs", import.meta.url)),
    sandbox: true,
    contextIsolation: true,
    nodeIntegration: false,
  };
}

function rendererFile(): string {
  return fileURLToPath(new URL("../renderer/index.html", import.meta.url));
}

// Carga el renderer compilado en una ventana oculta y llama al puente IPC real
// (preload → ipcMain → handler). Devuelve true solo si app:version respondió { ok: true }.
async function checkUi(): Promise<boolean> {
  const win = new BrowserWindow({ show: false, webPreferences: webPreferences() });
  try {
    await win.loadFile(rendererFile());
    const result: unknown = await win.webContents.executeJavaScript(
      "window.nonna.invoke('app:version', null).then((r) => r.ok === true)",
    );
    return result === true;
  } finally {
    win.destroy();
  }
}

function writeSmokeFail(file: string, error: unknown): void {
  try {
    appendFileSync(file, `NONNA_SMOKE_FAIL ${String(error)}\n`);
  } catch {
    // Sin acceso al archivo: el código de salida 1 es la única señal.
  }
}

// Modo smoke: prueba que el ejecutable arranca, que el preload expone window.nonna y que el
// IPC responde. Escribe en .tmp/smoke/smoke.txt (relativo al directorio actual) y sale.
async function runSmoke(): Promise<void> {
  const file = join(smokeDir, "smoke.txt");
  try {
    mkdirSync(smokeDir, { recursive: true });
    writeFileSync(file, "STARTED\n");
    registerIpc();
    if (!(await checkUi())) {
      throw new Error("window.nonna.invoke('app:version') no devolvió ok");
    }
    appendFileSync(file, `NONNA_SMOKE_OK version=${app.getVersion()} db=skipped ui=ok\n`);
    app.exit(0);
  } catch (error) {
    writeSmokeFail(file, error);
    app.exit(1);
  }
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    title: "Nonna",
    webPreferences: webPreferences(),
  });
  win.once("ready-to-show", () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event) => event.preventDefault());
  const devUrl = process.env.ELECTRON_RENDERER_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(rendererFile());
  }
}

const gotLock = isSmoke || app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  void app.whenReady().then(() => {
    if (isSmoke) {
      void runSmoke();
      return;
    }
    registerIpc();
    createWindow();
  });
  app.on("window-all-closed", () => app.quit());
}
```

`src/renderer/src/App.tsx`:

```tsx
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
```

`tests/unit/ipc-contract.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  ALL_CHANNELS_LISTED,
  fail,
  IPC_CHANNELS,
  type IpcHandlers,
  ok,
} from "../../src/shared/ipc.ts";

describe("contrato IPC", () => {
  it("lista cada canal exactamente una vez", () => {
    expect(new Set(IPC_CHANNELS).size).toBe(IPC_CHANNELS.length);
    expect(ALL_CHANNELS_LISTED).toBe(true);
  });

  it("ok y fail devuelven el sobre Result", () => {
    expect(ok({ a: 1 })).toEqual({ ok: true, data: { a: 1 } });
    expect(fail("NOT_FOUND", "No existe")).toEqual({
      ok: false,
      error: { code: "NOT_FOUND", message: "No existe" },
    });
  });

  it("un mapa de handlers incompleto no compila (lo decide pnpm typecheck)", () => {
    // @ts-expect-error — falta al menos un canal del contrato
    const incomplete: IpcHandlers = {};
    expect(incomplete).toBeDefined();
  });
});
```

**Acceptance**

Copiados del arreglo `acceptance` de esta tarea en `tasks.json` — idénticos salvo el énfasis.

1. **WHEN** `pnpm typecheck` runs **THE SYSTEM SHALL** exit 0, including the `@ts-expect-error` proof that an `IpcHandlers` map missing a channel does not compile.
2. **WHEN** `pnpm test tests/unit/ipc-contract.test.ts` runs **THE SYSTEM SHALL** exit 0 with every channel of `IPC_CHANNELS` listed exactly once and `ok`/`fail` returning the `{ ok, data }` / `{ ok, error: { code, message } }` envelope.
3. **WHEN** `pnpm build` runs **THE SYSTEM SHALL** write `out/main/index.js`, `out/preload/index.cjs` and `out/renderer/index.html`.
4. **WHEN** `pnpm smoke` runs after the build **THE SYSTEM SHALL** exit 0 and write a `NONNA_SMOKE_OK` line containing `ui=ok` to `.tmp/smoke/smoke.txt`, proving a hidden window loaded the built renderer and `window.nonna.invoke('app:version', null)` returned `{ ok: true }` through the preload.
5. **WHEN** `pnpm pack:dir` runs and `./release/win-unpacked/Nonna.exe --smoke` is executed **THE SYSTEM SHALL** exit 0 and rewrite `.tmp/smoke/smoke.txt` with a `NONNA_SMOKE_OK` line containing `ui=ok`.
6. **WHEN** `pnpm lint` runs **THE SYSTEM SHALL** exit 0 with zero errors and zero warnings.

**Verify** — cada comando, en orden, desde la raíz del proyecto. Cada uno sale 0 si la tarea está bien.

```bash
pnpm typecheck
pnpm lint
pnpm test tests/unit/ipc-contract.test.ts
pnpm build
test -f out/main/index.js
test -f out/preload/index.cjs
test -f out/renderer/index.html
rm -f .tmp/smoke/smoke.txt
pnpm smoke
grep -q "^NONNA_SMOKE_OK .*ui=ok" .tmp/smoke/smoke.txt
pnpm pack:dir
rm -f .tmp/smoke/smoke.txt
./release/win-unpacked/Nonna.exe --smoke
grep -q "^NONNA_SMOKE_OK .*ui=ok" .tmp/smoke/smoke.txt
```

**Checkpoint**

```bash
git add -- .
git commit -m "E1-T1 nonna paso 01: esqueleto Electron con IPC tipado y modo smoke" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-01-scaffold
```

Correr después de que el último `Verify` salga 0. El tag es el punto de retorno: si la tarea siguiente
sale mal, restaurar solo esta carpeta con `git checkout nonna-01-scaffold -- .` desde `nonna/` (y
borrar los archivos nuevos de la tarea fallida). Nunca `git reset --hard`, nunca `git add -A`.

### `E1-T2` — Base local SQLite con migraciones

**Depends on:** E1-T1 · **Priority:** p0

Escribir `schema.ts` y `client.ts` literales, correr `pnpm db:generate` (crea la migración y
`drizzle/meta/`), escribir la prueba y editar `runSmoke` en `src/main/index.ts`. El smoke empaquetado
de esta tarea es el gate que prueba que better-sqlite3 13 (N-API, `prebuilds/win32-x64.node`) carga
dentro de Electron 45 y que `resources/drizzle` existe. Si ese smoke falla con un error de módulo
nativo, **parar y reportar** (plan B en el riesgo de §20.2: recompilar con `@electron/rebuild`, que
requiere decisión); no cambiar `electron-builder.yml` por iniciativa propia.

**Files**
- `src/main/db/schema.ts` — nuevo
- `src/main/db/client.ts` — nuevo
- `drizzle/**` — la migración que emite `pnpm db:generate` para este esquema (nombre elegido por drizzle-kit) y `drizzle/meta/`
- `src/main/index.ts` — editar: carpeta de migraciones y smoke con base
- `tests/unit/db.test.ts` — nuevo

`src/main/db/schema.ts`:

```ts
import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { MENU_KINDS, PAYMENT_METHODS } from "../../shared/ipc.ts";

// Esquema local: única fuente. Después de editarlo: `pnpm db:generate`.
// Los check usan nombres de columna sin tabla (SQLite no acepta columnas calificadas en CHECK).

export const menuItems = sqliteTable(
  "menu_items",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: MENU_KINDS }).notNull(),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    priceCents: integer("price_cents").notNull(),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("menu_items_kind_name_key_unique").on(t.kind, t.nameKey),
    check("menu_items_kind_check", sql`kind in ('dish', 'garnish', 'drink')`),
    check("menu_items_price_check", sql`price_cents >= 0`),
  ],
);

export const cashSessions = sqliteTable(
  "cash_sessions",
  {
    id: text("id").primaryKey(),
    businessDate: text("business_date").notNull(),
    openedAt: text("opened_at").notNull(),
    openingCents: integer("opening_cents").notNull(),
    closedAt: text("closed_at"),
    cashSalesCents: integer("cash_sales_cents"),
    retirosCents: integer("retiros_cents"),
    expectedCents: integer("expected_cents"),
    countedCents: integer("counted_cents"),
    differenceCents: integer("difference_cents"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    index("cash_sessions_business_date_idx").on(t.businessDate),
    index("cash_sessions_closed_at_idx").on(t.closedAt),
    check("cash_sessions_opening_check", sql`opening_cents >= 0`),
  ],
);

export const comandas = sqliteTable(
  "comandas",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => cashSessions.id, { onDelete: "restrict" }),
    number: integer("number").notNull(),
    businessDate: text("business_date").notNull(),
    createdAt: text("created_at").notNull(),
    paymentMethod: text("payment_method", { enum: PAYMENT_METHODS }).notNull(),
    totalCents: integer("total_cents").notNull(),
    voidedAt: text("voided_at"),
    voidReason: text("void_reason"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    uniqueIndex("comandas_session_number_unique").on(t.sessionId, t.number),
    index("comandas_business_date_idx").on(t.businessDate),
    index("comandas_created_at_idx").on(t.createdAt),
    check(
      "comandas_payment_check",
      sql`payment_method in ('efectivo', 'transferencia', 'tarjeta')`,
    ),
    check("comandas_total_check", sql`total_cents >= 0`),
  ],
);

export const comandaLines = sqliteTable(
  "comanda_lines",
  {
    id: text("id").primaryKey(),
    comandaId: text("comanda_id")
      .notNull()
      .references(() => comandas.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
    itemId: text("item_id")
      .notNull()
      .references(() => menuItems.id, { onDelete: "restrict" }),
    itemKind: text("item_kind", { enum: ["dish", "drink"] }).notNull(),
    itemName: text("item_name").notNull(),
    itemUnitCents: integer("item_unit_cents").notNull(),
    garnishId: text("garnish_id").references(() => menuItems.id, { onDelete: "restrict" }),
    garnishName: text("garnish_name"),
    garnishUnitCents: integer("garnish_unit_cents").notNull().default(0),
    quantity: integer("quantity").notNull(),
    lineTotalCents: integer("line_total_cents").notNull(),
  },
  (t) => [
    index("comanda_lines_comanda_id_idx").on(t.comandaId),
    check("comanda_lines_kind_check", sql`item_kind in ('dish', 'drink')`),
    check("comanda_lines_quantity_check", sql`quantity between 1 and 99`),
  ],
);

export const retiros = sqliteTable(
  "retiros",
  {
    id: text("id").primaryKey(),
    sessionId: text("session_id")
      .notNull()
      .references(() => cashSessions.id, { onDelete: "restrict" }),
    businessDate: text("business_date").notNull(),
    createdAt: text("created_at").notNull(),
    amountCents: integer("amount_cents").notNull(),
    reason: text("reason").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [
    index("retiros_session_id_idx").on(t.sessionId),
    check("retiros_amount_check", sql`amount_cents > 0`),
  ],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export const outbox = sqliteTable(
  "outbox",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    entity: text("entity").notNull(),
    entityId: text("entity_id").notNull(),
    payload: text("payload").notNull(),
    createdAt: text("created_at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    nextAttemptAt: text("next_attempt_at"),
  },
  (t) => [
    index("outbox_next_attempt_at_idx").on(t.nextAttemptAt),
    check(
      "outbox_entity_check",
      sql`entity in ('cash_sessions', 'comandas', 'comanda_lines', 'retiros')`,
    ),
  ],
);
```

`src/main/db/client.ts`:

```ts
import Database from "better-sqlite3";
import { type BetterSQLite3Database, drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import * as schema from "./schema.ts";

// Único lugar que abre SQLite. ":memory:" en pruebas; archivo en la app.
export type Db = BetterSQLite3Database<typeof schema>;
export type DbHandle = { db: Db; sqlite: Database.Database; close: () => void };

export function openDatabase(file: string, migrationsFolder: string): DbHandle {
  const sqlite = new Database(file);
  if (file !== ":memory:") {
    sqlite.pragma("journal_mode = WAL");
  }
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle({ client: sqlite, schema });
  migrate(db, { migrationsFolder });
  return { db, sqlite, close: () => sqlite.close() };
}
```

Cambios en `src/main/index.ts`: agregar el import y las dos funciones, y reemplazar `runSmoke`
completa por esta versión (abre la base del smoke, mantiene la prueba de UI de E1-T1):

```ts
import { type DbHandle, openDatabase } from "./db/client.ts";

// Migraciones: en la app empaquetada están en resources/drizzle (extraResources); en desarrollo
// y en `pnpm smoke`, en <raíz>/drizzle.
export function migrationsFolder(): string {
  return app.isPackaged
    ? join(process.resourcesPath, "drizzle")
    : join(app.getAppPath(), "drizzle");
}

export function databaseFile(): string {
  return join(app.getPath("userData"), "nonna.db");
}

async function runSmoke(): Promise<void> {
  const file = join(smokeDir, "smoke.txt");
  let handle: DbHandle | null = null;
  try {
    mkdirSync(smokeDir, { recursive: true });
    writeFileSync(file, "STARTED\n");
    handle = openDatabase(join(smokeDir, "smoke.db"), migrationsFolder());
    const row = handle.sqlite.prepare("select count(*) as n from menu_items").get() as {
      n: number;
    };
    registerIpc();
    if (!(await checkUi())) {
      throw new Error("window.nonna.invoke('app:version') no devolvió ok");
    }
    appendFileSync(
      file,
      `NONNA_SMOKE_OK version=${app.getVersion()} db=ok items=${row.n} ui=ok\n`,
    );
    handle.close();
    handle = null;
    app.exit(0);
  } catch (error) {
    handle?.close();
    writeSmokeFail(file, error);
    app.exit(1);
  }
}
```

Desde E1-T3, `registerIpc` recibe dependencias: en el smoke se llama
`registerIpc({ db: handle.db, version: app.getVersion() })` con la base del smoke, nunca con la real.

`tests/unit/db.test.ts`:

```ts
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { is } from "drizzle-orm";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { openDatabase } from "../../src/main/db/client.ts";
import * as schema from "../../src/main/db/schema.ts";

// Cada tabla exportada por el esquema, sin lista a mano (si se agrega una, entra sola).
const TABLES = (Object.values(schema) as unknown[]).filter((value): value is SQLiteTable =>
  is(value, SQLiteTable),
);

const NOW = "2026-12-05T12:00:00.000Z";

describe("base local", () => {
  it("crea cada tabla del esquema con exactamente sus columnas", () => {
    expect(TABLES.length).toBeGreaterThan(0);
    const { sqlite, close } = openDatabase(":memory:", "drizzle");
    try {
      for (const table of TABLES) {
        const config = getTableConfig(table);
        const declared = config.columns.map((column) => column.name).sort();
        const real = (
          sqlite.prepare("select name from pragma_table_info(?)").all(config.name) as {
            name: string;
          }[]
        )
          .map((row) => row.name)
          .sort();
        expect(real, config.name).toEqual(declared);
      }
    } finally {
      close();
    }
  });

  it("rechaza una comanda que apunta a una sesión inexistente", () => {
    const { sqlite, close } = openDatabase(":memory:", "drizzle");
    try {
      expect(sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
      const insert = sqlite.prepare(
        "insert into comandas (id, session_id, number, business_date, created_at, payment_method, total_cents, updated_at) values (?, ?, 1, '2026-12-05', ?, 'efectivo', 0, ?)",
      );
      // Se afirma el código extendido de SQLite (estable), no el texto del mensaje.
      let code: string | undefined;
      try {
        insert.run("c-1", "sesion-inexistente", NOW, NOW);
      } catch (error) {
        code = (error as { code?: string }).code;
      }
      expect(code).toBe("SQLITE_CONSTRAINT_FOREIGNKEY");
    } finally {
      close();
    }
  });

  it("reabre un archivo en WAL con los datos intactos", () => {
    const dir = mkdtempSync(join(tmpdir(), "nonna-db-"));
    const file = join(dir, "nonna.db");
    try {
      const first = openDatabase(file, "drizzle");
      first.sqlite.prepare("insert into settings (key, value) values ('device.id', 'abc')").run();
      first.close();

      const second = openDatabase(file, "drizzle");
      const row = second.sqlite
        .prepare("select value from settings where key = 'device.id'")
        .get() as { value: string } | undefined;
      expect(row?.value).toBe("abc");
      expect(second.sqlite.pragma("journal_mode", { simple: true })).toBe("wal");
      expect(second.sqlite.pragma("foreign_keys", { simple: true })).toBe(1);
      second.close();
    } finally {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    }
  });
});
```

**Acceptance**

1. **WHEN** `pnpm db:generate` runs on the step-2 schema **THE SYSTEM SHALL** exit 0 and write the SQL migration and `drizzle/meta/_journal.json` into `drizzle/`.
2. **WHEN** `pnpm test tests/unit/db.test.ts` applies the migrations to an in-memory database **THE SYSTEM SHALL** find every table declared in `src/main/db/schema.ts` with exactly the columns the schema declares.
3. **WHEN** a database file written by a previous run is reopened by `openDatabase` **THE SYSTEM SHALL** return the previously written rows intact, report `journal_mode` `wal` and `foreign_keys` `1`.
4. **WHEN** a `comandas` row references a `session_id` that does not exist **THE SYSTEM SHALL** reject the insert with error code `SQLITE_CONSTRAINT_FOREIGNKEY`.
5. **WHEN** `pnpm smoke` runs after `pnpm build` **THE SYSTEM SHALL** exit 0 and write `db=ok` and `ui=ok` on the `NONNA_SMOKE_OK` line of `.tmp/smoke/smoke.txt`, proving `better-sqlite3` loads inside Electron.
6. **WHEN** `./release/win-unpacked/Nonna.exe --smoke` runs after `pnpm pack:dir` **THE SYSTEM SHALL** exit 0 and write `db=ok` and `ui=ok`, proving the packaged app finds its native module and the `drizzle` migrations under `resources`.

**Verify**

```bash
pnpm db:generate
test -f drizzle/meta/_journal.json
pnpm test tests/unit/db.test.ts
pnpm typecheck
pnpm lint
pnpm build
rm -f .tmp/smoke/smoke.txt
pnpm smoke
grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt
pnpm pack:dir
rm -f .tmp/smoke/smoke.txt
./release/win-unpacked/Nonna.exe --smoke
grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt
```

**Checkpoint**

```bash
git add -- .
git commit -m "E1-T2 nonna paso 02: base local SQLite con migraciones" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-02-local-db
```

Rollback: `git checkout nonna-01-scaffold -- .` desde `nonna/`. Nunca `git reset --hard`.

### `E1-T3` — Servicio de menú y canales IPC

**Depends on:** E1-T2 · **Priority:** p0

Crear `src/main/ipc.ts` y mover ahí el mapa de handlers y el bucle `ipcMain.handle` que hoy están en
`index.ts` (exportando `registerIpc(deps: { db: Db; version: string })`, con `const handlers:
IpcHandlers = { … }`, envoltura `try/catch` → `fail("INTERNAL", "Error inesperado")` con
`console.error`, y `new Date()` como `now` en cada handler). `index.ts` abre la base real
(`openDatabase(databaseFile(), migrationsFolder())`) fuera de `--smoke` y llama `registerIpc`; en
`--smoke`, `runSmoke` llama `registerIpc({ db: handle.db, version: app.getVersion() })` con la base del
smoke (nunca la real) antes de `checkUi()`.
El servicio valida con zod (`kind` ∈ `MENU_KINDS`; `name` recortado 1..60; `priceCents` entero
0..100 000 000; `sortOrder` entero ≥ 0), calcula `name_key = name.trim().toLowerCase()` y busca
duplicados por (`kind`, `name_key`) entre **todos** los ítems, activos o no (excluyendo el propio en
`update`). `listMenu` ordena por kind (`dish`, `garnish`, `drink`), `sort_order`, `name`. Nunca borra.

**Files**
- `src/main/services/menu.ts` — nuevo: `listMenu`, `createMenuItem`, `updateMenuItem`, `setMenuItemActive`
- `src/main/ipc.ts` — nuevo: `registerIpc` y el mapa `IpcHandlers`
- `src/main/index.ts` — editar: abrir la base, llamar `registerIpc` (también en el smoke, con la base del smoke)
- `src/shared/ipc.ts` — editar: `MenuItem` y canales `menu:list`, `menu:create`, `menu:update`, `menu:setActive`
- `tests/unit/menu.test.ts` — nuevo

**Acceptance**

1. **WHEN** `createMenuItem` receives `{ kind: "dish", name: "Pollo al spiedo", priceCents: 850000 }` **THE SYSTEM SHALL** insert one active `menu_items` row with a UUID `id` and return it inside `{ ok: true, data }`.
2. **WHEN** `createMenuItem` or `updateMenuItem` receives a name already used by another item of the same kind, compared trimmed and case-insensitive **THE SYSTEM SHALL** return `{ ok: false, error: { code: "DUPLICATE_NAME" } }` and write nothing.
3. **WHEN** `createMenuItem` receives a negative or non-integer `priceCents`, an empty name or an unknown `kind` **THE SYSTEM SHALL** return error code `VALIDATION` and write nothing.
4. **WHEN** `setMenuItemActive` sets `active: false` on an item **THE SYSTEM SHALL** keep the row, and `listMenu` with `includeInactive: false` SHALL omit it while `includeInactive: true` SHALL return it.
5. **WHEN** `pnpm typecheck` runs **THE SYSTEM SHALL** exit 0 with the handler map in `src/main/ipc.ts` typed as `IpcHandlers`, so a channel without a handler fails compilation.

**Verify**

```bash
pnpm test tests/unit/menu.test.ts
pnpm test tests/unit/ipc-contract.test.ts
pnpm typecheck
pnpm lint
pnpm build
rm -f .tmp/smoke/smoke.txt
pnpm smoke
grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt
```

**Checkpoint**

```bash
git add -- .
git commit -m "E1-T3 nonna paso 03: servicio de menu y canales IPC" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-03-menu-service
```

Rollback: `git checkout nonna-02-local-db -- .` desde `nonna/`.

### `E1-T4` — Pantalla Menú, navegación y dinero

**Depends on:** E1-T3 · **Priority:** p0

`formatCents` y `parsePesos` sin `Intl` ni `toLocaleString` (aritmética entera y concatenación, así la
salida no depende del runtime). `formatCents`: signo `-` delante si es negativo, `$ `, miles con `.`,
dos decimales con `,` (`123450` → `$ 1.234,50`; `-200000` → `-$ 2.000,00`). `parsePesos`: ignora
espacios y `$` iniciales; acepta dígitos con miles opcionales `.` en grupos de tres y hasta dos
decimales tras `,`; cualquier otra cosa (incluidos `1.5` y negativos) → `null`. `App.tsx` pasa a tener
encabezado con "Nonna", `data-testid="app-version"` y seis botones de navegación (`Vender`, `Caja`,
`Historial`, `Informes`, `Menú`, `Ajustes`; ≥ 48 px de alto, `aria-current="page"` en la activa; estado
con `useState`, sin router). Las secciones aún no construidas muestran `Esta sección se completa más
adelante.`. `MenuScreen`: lista agrupada (Platos, Guarniciones, Bebidas) con nombre, precio e insignia
`Inactivo`; casilla `Solo activos` marcada por defecto; formulario `Nuevo producto` (tipo, nombre,
precio) con error `Precio inválido`; edición en línea; botón `Desactivar`/`Activar`. Vacío: `Todavía no
cargaste productos`. El e2e usa `test`, `expect`, `launchApp`, `firstPage` de `./fixtures.ts` y relanza
con `launchApp(dataDir)` para probar la persistencia.

**Files**
- `src/renderer/src/App.tsx` — editar: encabezado y navegación
- `src/renderer/src/screens/MenuScreen.tsx` — nuevo
- `src/shared/money.ts` — nuevo: `formatCents`, `parsePesos`
- `tests/unit/money.test.ts` — nuevo
- `tests/e2e/desktop.menu.spec.ts` — nuevo

**Acceptance**

1. **WHEN** `pnpm test tests/unit/money.test.ts` runs **THE SYSTEM SHALL** exit 0 asserting `formatCents(123450)` is `"$ 1.234,50"`, `formatCents(0)` is `"$ 0,00"`, `parsePesos("1.234,5")` is `123450`, `parsePesos("850")` is `85000` and `parsePesos("1.5")` and `parsePesos("-3")` are `null`.
2. **WHEN** the menu e2e creates a dish "Milanesa napolitana" at "9.500" through the Menú screen **THE SYSTEM SHALL** list it with the text `$ 9.500,00` and it SHALL still be listed after the app is relaunched on the same data directory.
3. **WHEN** the user deactivates that dish **THE SYSTEM SHALL** show it with the label `Inactivo` only when the `Solo activos` filter is unchecked.
4. **WHEN** a price input contains `abc` and the user saves **THE SYSTEM SHALL** show the error text `Precio inválido` and create no item.
5. **WHEN** the app shell renders **THE SYSTEM SHALL** expose navigation buttons with accessible names `Vender`, `Caja`, `Historial`, `Informes`, `Menú` and `Ajustes`, each at least 48 px tall.

**Verify**

```bash
pnpm test tests/unit/money.test.ts
pnpm typecheck
pnpm lint
pnpm build
pnpm test:e2e tests/e2e/desktop.menu.spec.ts
```

**Checkpoint**

```bash
git add -- .
git commit -m "E1-T4 nonna paso 04: pantalla Menu, navegacion y dinero" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-04-menu-ui
```

Rollback: `git checkout nonna-03-menu-service -- .` desde `nonna/`.

### `E1-T5` — Servicio de caja y retiros

**Depends on:** E1-T3 · **Priority:** p0

`dates.ts`, puro y sin `Intl`: `businessDateOf(d)` con componentes locales (`YYYY-MM-DD`);
`rangeFor(period, key)` → `{ from, to }` inclusivo (`day` `2026-12-05`, `month` `2026-12` →
`2026-12-01`..`2026-12-31`, `year` `2026`); `isClockBehind(now, latestIso)` (`true` si `now` es más de
5 minutos anterior a `latestIso`; `false` si `latestIso` es `null`); `formatDateTime(iso)` →
`dd/mm/aaaa hh:mm` local y `formatTime(iso)` → `hh:mm`. `cash.ts` implementa las reglas de caja 1–6 de
arriba; `business_date` de la sesión = `businessDateOf(now)` al abrir; retiros y cierres copian el de la
sesión. El esperado actual se calcula con SQL sobre comandas no anuladas `efectivo` de la sesión menos
retiros. `SessionSummary.byPayment` suma comandas no anuladas por medio. Como el servicio de comandas
llega en E1-T6, la prueba inserta comandas directamente con drizzle.

**Files**
- `src/main/services/cash.ts` — nuevo
- `src/shared/dates.ts` — nuevo
- `src/shared/ipc.ts` — editar: `CashSession`, `SessionSummary`, `Retiro` y los seis canales `session:*`/`retiro:*`
- `src/main/ipc.ts` — editar: sus handlers
- `tests/unit/cash.test.ts` — nuevo

**Acceptance**

1. **WHEN** `openSession` runs with `openingCents: 0` and no session is open **THE SYSTEM SHALL** create one `cash_sessions` row whose `business_date` is the device-local date of `opened_at`.
2. **WHEN** `openSession` runs while another session is open **THE SYSTEM SHALL** return error code `SESSION_ALREADY_OPEN` and leave exactly one open session.
3. **WHEN** `createRetiro` receives an amount greater than the current expected cash, or an empty reason **THE SYSTEM SHALL** return error code `INSUFFICIENT_CASH` or `VALIDATION` respectively and write no `retiros` row.
4. **WHEN** `closeSession` runs on a session with fondo 10000, cash comandas totalling 50000, a voided cash comanda of 7000, a transferencia comanda of 30000 and retiros of 15000 **THE SYSTEM SHALL** store `expected_cents` 45000 and `difference_cents` equal to `countedCents` minus 45000.
5. **WHEN** a session opened at 23:30 local time is closed at 01:15 the next day **THE SYSTEM SHALL** keep `business_date` equal to the opening date.
6. **WHEN** `isClockBehind` compares a device time more than 5 minutes earlier than the latest recorded comanda **THE SYSTEM SHALL** return `true`, and `false` otherwise.

**Verify**

```bash
pnpm test tests/unit/cash.test.ts
pnpm typecheck
pnpm lint
pnpm build
```

**Checkpoint**

```bash
git add -- .
git commit -m "E1-T5 nonna paso 05: servicio de caja y retiros" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-05-cash-service
```

Rollback: `git checkout nonna-04-menu-ui -- .` desde `nonna/`.

### `E1-T6` — Servicio de comandas y anulación

**Depends on:** E1-T5 · **Priority:** p0

`cart.ts` puro: `lineTotalCents(itemUnitCents, garnishUnitCents, quantity)`, `cartTotalCents(lines)`, y
para el renderer `addToCart(cart, item, garnish | null)` (la misma combinación plato+guarnición suma 1 a
la cantidad, tope 99), `changeQuantity`, `removeLine`. `createComanda` (todo en una transacción de
better-sqlite3): zod (`paymentMethod` ∈ `PAYMENT_METHODS`; `lines` 1..50; `itemId` uuid; `garnishId`
uuid o `null`; `quantity` entero 1..99); exige sesión abierta (`NO_OPEN_SESSION`); cada ítem existe
(`NOT_FOUND`), activo (`INACTIVE_ITEM`), `dish` o `drink` (un `garnish` como ítem → `VALIDATION`);
`garnishId` solo con `dish` (si no, `VALIDATION`) y debe ser `garnish` activo; precios leídos de
`menu_items` dentro de la transacción; `number` = máximo de la sesión + 1; `business_date` = el de la
sesión. `voidComanda`: `NOT_FOUND`, `ALREADY_VOIDED`, `SESSION_CLOSED`; pone `voided_at`, `void_reason`,
`updated_at`. `listComandas`: orden `created_at` descendente; `query` = número exacto o `like` sin
distinguir mayúsculas sobre `item_name`/`garnish_name`; `total` = cantidad que cumple el filtro;
`Comanda.sessionClosed` = la sesión tiene `closed_at`. Nunca confiar en precios del renderer.

**Files**
- `src/main/services/comandas.ts` — nuevo
- `src/shared/cart.ts` — nuevo
- `src/shared/ipc.ts` — editar: `ComandaLine`, `Comanda`, `ComandaQuery` y los cuatro canales `comanda:*`
- `src/main/ipc.ts` — editar: sus handlers
- `tests/unit/comandas.test.ts` — nuevo

**Acceptance**

1. **WHEN** `createComanda` receives one line of 2 × a dish priced 850000 with a guarnición priced 200000 paid `efectivo` **THE SYSTEM SHALL** store `total_cents` 2100000 and a line snapshotting `item_name`, `garnish_name`, `item_unit_cents` 850000, `garnish_unit_cents` 200000 and `line_total_cents` 2100000.
2. **WHEN** the dish price is later changed to 990000 **THE SYSTEM SHALL** keep the stored comanda and line amounts unchanged.
3. **WHEN** `createComanda` runs with no open session **THE SYSTEM SHALL** return error code `NO_OPEN_SESSION` and write no row.
4. **WHEN** a line references an inactive item, uses a guarnición on a drink, or has quantity 0 **THE SYSTEM SHALL** return error code `INACTIVE_ITEM`, `VALIDATION` or `VALIDATION` respectively and write no row.
5. **WHEN** `voidComanda` runs on a comanda of the open session **THE SYSTEM SHALL** set `voided_at` and keep the row, and WHEN it runs again THE SYSTEM SHALL return `ALREADY_VOIDED`.
6. **WHEN** `voidComanda` targets a comanda whose session is closed **THE SYSTEM SHALL** return error code `SESSION_CLOSED` and leave the row unchanged.

**Verify**

```bash
pnpm test tests/unit/comandas.test.ts
pnpm test tests/unit/cash.test.ts
pnpm typecheck
pnpm lint
pnpm build
```

**Checkpoint**

```bash
git add -- .
git commit -m "E1-T6 nonna paso 06: servicio de comandas y anulacion" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-06-comanda-service
```

Rollback: `git checkout nonna-05-cash-service -- .` desde `nonna/`.

---

## Aceptación de la épica

La épica está hecha cuando todas sus tareas están `done` **y**:

1. **WHEN** `pnpm test` runs after E1-T6 **THE SYSTEM SHALL** exit 0 with the menu, cash, comanda, database and IPC contract suites all passing and 0 skipped.
2. **WHEN** `./release/win-unpacked/Nonna.exe --smoke` runs on the build packaged in E1-T2 **THE SYSTEM SHALL** have written `db=ok`, so a native-module failure is caught here and not at the installer.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm build && pnpm test:e2e tests/e2e/desktop.menu.spec.ts
```

Desde la raíz del proyecto. Ambos criterios los deciden estos comandos y el Verify de E1-T2.

## Trampas

- **`git add -A` o `git reset --hard`** — el repo padre tiene cambios sin commitear fuera de `nonna/`; ambos los tocarían. Solo `git add -- .` y `git commit … -- .` desde `nonna/`; rollback con `git checkout <tag> -- .`.
- **Abrir la base en `--smoke` con la ruta real** — el smoke usa `.tmp/smoke/smoke.db`, nunca `%APPDATA%\Nonna\nonna.db`.
- **Inventar el nombre de la migración** — drizzle-kit lo elige. No escribir rutas tipo `drizzle/0000_x.sql` en ningún lado; verificar el efecto (`db.test.ts`).
- **Importar `electron` en un servicio** — rompe Vitest. Si un servicio necesita algo de Electron, se le pasa como parámetro desde `src/main/ipc.ts`.
- **Floats para plata** — `9.5 * 100` no es `950` exacto en todos los casos; `parsePesos` trabaja con texto y enteros.
- **Sesión que cruza la medianoche** — la fecha comercial es la de la apertura; no recalcular `businessDateOf(now)` al crear una comanda o un retiro.
- **Playwright sin `pnpm build`** — los e2e lanzan `electron .`, que ejecuta `out/main/index.js`; sin build prueban código viejo.

## Antes de seguir

- [ ] Todas las tareas de esta épica están `done` en `tasks.json` — ninguna `in_progress`.
- [ ] Pasaron todos los comandos `verify` de cada tarea, no solo el primero.
- [ ] No se editó ningún comando `verify` ni se salteó uno porque faltara un archivo.
- [ ] **Cada tarea tiene su tag** — `git tag -l 'nonna-*'` lista `nonna-01-scaffold` … `nonna-06-comanda-service`.
- [ ] El gate pasa limpio desde la raíz del proyecto.
- [ ] Cada contrato "Producido" existe con la firma indicada.
- [ ] No se modificó ningún archivo fuera del subárbol.
- [ ] `.env.example` no cambia: esta épica no agrega variables.
- [ ] Un commit por tarea, con el id de la tarea al principio del mensaje, seguido de su tag.
