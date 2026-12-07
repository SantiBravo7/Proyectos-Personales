# Nonna

Punto de venta offline para una rotisería (Windows 10/11 x64, un solo usuario, sin contraseña) que
sube sus ventas a Supabase cuando hay internet, más un tablero web de solo lectura para el dueño.

## Comandos

Todos se corren desde la raíz del proyecto (`nonna/`), en Git Bash.

| Tarea | Comando |
|---|---|
| Instalar | `pnpm install` (CI / gate: `pnpm install --frozen-lockfile`) |
| App en desarrollo | `pnpm dev` |
| Compilar escritorio | `pnpm build` → `out/main/index.js`, `out/preload/index.cjs`, `out/renderer/index.html` |
| Smoke del ejecutable | `rm -f .tmp/smoke/smoke.txt && pnpm smoke && grep -q "^NONNA_SMOKE_OK .*ui=ok" .tmp/smoke/smoke.txt` (ventana oculta + IPC real) |
| Empaquetado sin instalador | `pnpm pack:dir` → `release/win-unpacked/Nonna.exe` (`--smoke` igual que arriba) |
| Instalador | `pnpm dist` → `release/nonna-setup-1.0.0.exe` |
| Typecheck | `pnpm typecheck` |
| Lint / formato | `pnpm lint` · `pnpm format` |
| Unitarias | `pnpm test` · un archivo: `pnpm test tests/unit/menu.test.ts` |
| E2E escritorio | `pnpm build && pnpm test:e2e` · uno: `pnpm test:e2e tests/e2e/desktop.sell.spec.ts` |
| E2E web (mock) | `pnpm test:e2e:web` |
| Migración local | `pnpm db:generate` (después de editar `src/main/db/schema.ts`) |
| Web dev / build | `pnpm web:dev` · `pnpm web:build` → `dist-web/` |

**Gate:** `pnpm typecheck && pnpm lint && pnpm test` pasa antes de marcar cualquier tarea como hecha.

Runtime: Node `>=24` (`.nvmrc`), pnpm según `packageManager` (12.26.0). No hay corepack. Versiones:
mirar `pnpm-lock.yaml`, nunca adivinar.

## Stack

Electron 45 · React 19 · TypeScript 6 · Vite 8 + electron-vite · Tailwind 4 · SQLite
(better-sqlite3) + Drizzle · zod · Vitest + Playwright · Biome · Supabase (Postgres + Auth Google)
· Cloudflare Workers static assets.

## Arquitectura

**Recorrido de una venta.** `screens/SellScreen.tsx` → `window.nonna.invoke("comanda:create", …)`
→ `src/preload/index.ts` (contextBridge, valida el canal) → `ipcMain.handle` en `src/main/ipc.ts`
→ `src/main/services/comandas.ts` (zod + transacción) → SQLite vía `src/main/db/client.ts`. En la
misma transacción se encola el cambio en `outbox`; `src/main/services/sync.ts` lo sube a Supabase
(REST, upsert por UUID) cuando hay red.

| Capa | Puede importar | Nunca |
|---|---|---|
| `src/renderer/**` | `src/shared/**`, React | `electron`, `node:*`, `src/main/**` |
| `src/preload/index.ts` | `electron` (solo `contextBridge`, `ipcRenderer`), tipos de `src/shared/ipc.ts` | Node APIs (el preload corre con sandbox: no hay `Buffer`, ni `fs`) |
| `src/main/services/**` | `src/main/db/**`, `src/shared/**`, `node:*` | `electron` (así se prueban con Vitest) |
| `src/main/index.ts`, `src/main/ipc.ts` | todo `src/main/**`, `electron` | lógica de negocio (va en services) |
| `src/shared/**` | nada interno salvo `src/shared/**` | `electron`, `node:*`, drizzle |
| `web/src/**` | `src/shared/**`, `@supabase/supabase-js` | `src/main/**`, `src/renderer/**` (salvo `theme.css`) |

| Concepto | Única fuente |
|---|---|
| Contrato IPC (canales, tipos, errores) | `src/shared/ipc.ts` — `IpcContract`, `IPC_CHANNELS`, `Result<T>` |
| Esquema local | `src/main/db/schema.ts` → `pnpm db:generate` → `drizzle/` |
| Esquema nube + RLS | `supabase/migrations/` (`0001` esquema y RLS, `0002` permisos de la API) |
| Fila local → fila nube | `src/shared/cloud.ts` |
| Totales e informes | `src/shared/reports.ts` (`buildReport`, lo usan escritorio y web) |
| Dinero | `src/shared/money.ts` — centavos enteros; `formatCents`, `parsePesos` |
| Fecha comercial | `src/shared/dates.ts` — `businessDateOf` (hora local del equipo) |
| Tokens de diseño | `src/renderer/src/theme.css` |

## Reglas de código

1. **Dinero = centavos enteros** (`*Cents: number`). Nunca `float` para plata; formatear solo con `formatCents`.
2. **Imports relativos con extensión `.ts`/`.tsx`** (`import { ok } from "../shared/ipc.ts"`). Sin alias, sin barrels.
3. **Todo handler IPC devuelve `Result<T>`** (`{ ok: true, data } | { ok: false, error: { code, message } }`) con `code` de `ErrorCode`. Nunca lanza hacia el renderer.
4. **Validar con zod en el servicio** (la entrada del renderer es `unknown`). Precios siempre se leen de la base en el proceso main, nunca del renderer.
5. **Toda mutación que la nube debe ver encola `outbox` dentro de la misma transacción** (`enqueue` de `sync.ts`).
6. **Componentes ≤ 250 líneas**, un componente exportado por archivo. Todo `<button>` lleva `type`.
7. **IDs = `crypto.randomUUID()`**; timestamps = ISO UTC (`new Date().toISOString()`); fecha comercial = la de la sesión de caja.
8. **Sin dependencias nuevas** sin justificarlo en el commit; la lista está en el blueprint §11.

## Sistema de diseño

Tokens en `src/renderer/src/theme.css`; los componentes usan solo clases de token (`bg-primary`, `text-fg-muted`), nunca hex.

| Rol | Claro | Oscuro |
|---|---|---|
| Primario (botones, foco) | `#b4441b` | `#e8743f` |
| Texto sobre primario | `#ffffff` | `#1a1612` |
| Fondo | `#fffbf5` | `#1a1612` |
| Superficie | `#ffffff` | `#252019` |
| Borde | `#e7dccb` | `#3d352b` |
| Texto | `#2b2118` | `#f5eee4` |
| Texto secundario | `#6b5d4f` | `#b8ac9c` |
| Error / anular | `#b42318` | `#f97066` |
| Éxito | `#1f7a3f` | `#4ade80` |

- **Tipo:** Segoe UI (sistema, sin descargas). `text-display` 40/48 700 · `text-title` 24/32 600 · `text-body` 18/28 · `text-small` 15/22. Cifras con `tabular-nums`.
- **Espaciado:** base 4 px — 4, 8, 12, 16, 24, 32, 48, 64.
- **Controles:** botones ≥ 56 px de alto (navegación ≥ 48 px), mosaicos de producto ≥ 96 px; radio 12 px controles, 16 px tarjetas.
- **Movimiento:** 150 ms `ease-out`, solo color/opacidad; `prefers-reduced-motion` lo anula.
- **Modo oscuro:** clase `dark` en `<html>`, guardada en `localStorage` `nonna.theme`. Claro por defecto.

## Entorno

| Variable | Requerida | Usada por | Origen |
|---|---|---|---|
| `NONNA_DATA_DIR` | no | `src/main/index.ts` (carpeta de datos alternativa) | la ponen las pruebas e2e |
| `VITE_SUPABASE_URL` | solo para publicar la web | `web/src/main.tsx` | Supabase › Project Settings › API |
| `VITE_SUPABASE_ANON_KEY` | solo para publicar la web | `web/src/main.tsx` | idem (clave pública) |

La configuración de nube del escritorio (URL, clave pública, cuenta técnica) se carga en Ajustes; la
contraseña se guarda cifrada con `safeStorage` (API asíncrona). Nunca hay `service_role` en el código.

## Reglas por área

| Archivo | Aplica a |
|---|---|
| `.claude/rules/data-and-sync.md` | `src/main/**`, `drizzle/**`, `supabase/**`, `src/shared/cloud.ts` |
| `.claude/rules/ui.md` | `src/renderer/**`, `web/**` |
| `.claude/rules/tests.md` | `tests/**` |

Habilidades del proyecto: `.claude/skills/add-ipc-channel/`, `.claude/skills/change-local-schema/`.
Orden de construcción: `blueprints/nonna/tasks.json` y `blueprints/nonna/epics/`.

## Innegociable

1. **Los datos locales son la verdad.** Vender, anular, retirar y cerrar caja funcionan sin internet; la sincronización nunca bloquea ni borra datos locales.
2. **Nunca borrar comandas ni ítems del menú:** se anulan / desactivan. Las líneas guardan nombre y precio del momento.
3. **Nunca `service_role` ni secretos en el repo, el renderer o el bundle web.**
4. **Git:** este proyecto vive dentro de un repo padre. Nunca `git init`, nunca `git add -A`. Commits con `git add -- .` y `git commit … -- .` desde `nonna/`; tags `nonna-NN-<slug>`.
5. **Nunca editar a mano `drizzle/`** (lo genera `pnpm db:generate`) ni los archivos de `out/`, `release/`, `dist-web/`.
6. **Nunca marcar una tarea hecha con un gate en rojo, ni editar un comando `verify`.**
7. Nada de lo que el blueprint §1 lista como fuera de alcance (impresión, AFIP/ARCA, stock, multiusuario, ranking, ventas desde la web, autoactualización, pagos mixtos).
