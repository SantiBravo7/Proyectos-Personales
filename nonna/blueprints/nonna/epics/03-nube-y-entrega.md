# Epic 03: Nube y entrega

> Al terminar existe el esquema de Supabase con RLS listo para pegar, la PC sube sus ventas por una
> cola con reintentos, Ajustes configura la cuenta técnica cifrada, el tablero web de solo lectura
> funciona en el celular (probado con datos simulados) y el instalador NSIS está generado con sus guías.

| | |
|---|---|
| **Epic id** | `03-nube-y-entrega` |
| **Tasks** | `E3-T1` … `E3-T6` |
| **Depends on** | `01-base-y-ventas`, `02-mostrador-y-respaldo` |
| **Unlocks** | nada — es la última; después viene el gate §20.1 y la puesta en marcha manual |
| **Parallel with** | ninguno |

No hace falta ningún otro archivo para completar esta épica. Todo lo de abajo se repite a propósito.

---

## Stack

Electron 45.6.1 · React 19 · TypeScript ~6.0.3 · Vite 8 + electron-vite 6 · Tailwind 4 · SQLite
(better-sqlite3 13 + Drizzle 0.45) · zod 4 · Vitest 5 + Playwright 1.65 · Biome 2.6 · electron-builder
26 · Supabase (Postgres + Auth con Google; el escritorio usa REST con `fetch`, la web usa
`@supabase/supabase-js` 2.120) · Cloudflare Workers static assets (wrangler 4).
Gestor: `pnpm` (12.x; `packageManager` fija 12.26.0; **no hay corepack**). Runtime en `.nvmrc` (`24`).
Versiones en `pnpm-lock.yaml` — leerlo, nunca adivinar.

| Tarea | Comando |
|---|---|
| Typecheck | `pnpm typecheck` |
| Lint | `pnpm lint` |
| Prueba (un archivo) | `pnpm test tests/unit/sync.test.ts` |
| Compilar escritorio | `pnpm build` |
| E2E escritorio (un archivo) | `pnpm test:e2e tests/e2e/desktop.settings.spec.ts` |
| E2E web (mock) | `pnpm test:e2e:web tests/e2e/web.dashboard.spec.ts` (levanta solo `pnpm web:build:mock && pnpm web:preview:mock` en `:4173`) |
| Build web publicable | `pnpm web:build` → `dist-web/` |
| Instalador | `pnpm dist` → `release/nonna-setup-1.0.0.exe` y `release/win-unpacked/Nonna.exe` |
| Servicios locales | ninguno: la nube se reemplaza por `tests/helpers/fake-supabase.ts` (servidor `node:http` que levanta cada prueba en `127.0.0.1`, puerto 0) |

**Gate:** `pnpm typecheck && pnpm lint && pnpm test` pasa antes de marcar cualquier tarea como hecha.

**Ninguna tarea necesita cuenta de Supabase, de Google, de Cloudflare, ni secretos, ni Docker, ni
`supabase start`.** El SQL se prueba estáticamente; la sincronización, contra el servidor falso; la web,
con datos simulados. La verificación contra la nube real es manual y posterior al build
(`docs/puesta-en-marcha.md`, que escribe E3-T6). Prohibido correr `pnpm deploy:web` o `wrangler`.

## Subárbol de directorios

```
supabase/migrations/0001_nonna_init.sql   # NUEVO (E3-T1) — escrito a mano, literal abajo
src/
  shared/
    cloud.ts                   # NUEVO (E3-T1) — CLOUD_TABLES, tipos Cloud*, toCloudRow
    ipc.ts                     # existe — editar (E3-T3)
    reports.ts  dates.ts  money.ts   # existen, solo lectura (los importa la web)
  main/
    services/sync.ts           # NUEVO (E3-T2)
    services/cash.ts           # existe — editar (E3-T2: enqueue)
    services/comandas.ts       # existe — editar (E3-T2: enqueue)
    ipc.ts                     # existe — editar (E3-T3: nube, safeStorage, bucle)
  renderer/src/
    screens/SettingsScreen.tsx # NUEVO (E3-T3)
    App.tsx                    # existe — editar (E3-T3)
web/
  index.html  src/styles.css   # existen (workspace), solo lectura
  src/env.d.ts                 # NUEVO (E3-T4)
  src/data.ts  src/auth.ts  src/mock.ts   # NUEVO (E3-T4)
  src/main.tsx  src/App.tsx    # NUEVO (E3-T5)
docs/instalacion.md  docs/puesta-en-marcha.md   # NUEVO (E3-T6)
tests/
  unit/cloud-sql.test.ts       # E3-T1
  helpers/fake-supabase.ts     # E3-T2
  unit/sync.test.ts            # E3-T2
  e2e/desktop.settings.spec.ts # E3-T3
  unit/web-data.test.ts        # E3-T4
  e2e/web.dashboard.spec.ts    # E3-T5
```

Fuera de este subárbol no hay nada que tocar. Si una tarea parece exigir otro archivo, parar y reportar.

## Modelo de datos tocado acá

| Entidad | Campos | Notas |
|---|---|---|
| `outbox` (local) | `id` autoincrement, `entity`, `entity_id`, `payload` (JSON ya mapeado), `created_at`, `attempts`, `last_error`, `next_attempt_at` | se llena en la misma transacción que cada cambio; se vacía al subir |
| `settings` (local) | `device.id`, `cloud.url`, `cloud.anonKey`, `cloud.email`, `cloud.passwordEnc` (base64 de bytes de `safeStorage`), `sync.lastSuccessAt`, `sync.lastError` | la contraseña nunca en texto plano |
| `cash_sessions`, `comandas`, `comanda_lines`, `retiros` (nube) | mismas columnas que SQLite (`uuid`, `date`, `timestamptz`, `bigint`) + `synced_at default now()` | upsert por `id` |
| `device_status` (nube) | `device_id` PK, `last_sync_at`, `app_version`, `pending_count` | upsert por `device_id`; alimenta "Última sincronización" de la web |
| `allowed_identities` (nube) | `email` PK en minúscula, `role` `owner`/`device` | sin políticas: ilegible por API; la leen `nonna_role()` y el hook (security definer) |

## Contratos

**Consumidos** — ya existen:

| De | Interfaz | Garantía |
|---|---|---|
| 01 | `openDatabase(file, migrationsFolder)` → `{ db, sqlite, close }`; tablas `outbox`, `settings` | creadas en E1-T2 |
| 01 | `openSession`, `closeSession`, `createRetiro` (`cash.ts`), `createComanda`, `voidComanda` (`comandas.ts`) | cada uno corre en una transacción; devuelven `Result<T>` |
| 01 | `registerIpc({ db, version })`, mapa `IpcHandlers`, `IPC_CHANNELS` | agregar canal = contrato + lista + handler |
| 02 | `buildReport({ period, key, payments, items, retiros, closings })` y tipos `DailyPaymentRow`, `DailyItemRow`, `DailyRetiroRow`, `Report` en `src/shared/reports.ts` | puro, sin drizzle |
| 02 | `runManualBackup`, `getBackupStatus`; canales `backup:status`, `backup:run`, `backup:openFolder` | carpeta `<userData>/backups` |
| 02 | botón `Modo oscuro`/`Modo claro` y clave `nonna.theme` | en `App.tsx` |
| 01 | `src/shared/dates.ts` → `businessDateOf`, `rangeFor`, `formatDateTime` | sin `Intl` |
| workspace | `tests/e2e/fixtures.ts` → `test`, `expect`, `invoke`, `launchApp`, `firstPage` | carpeta de datos por prueba (`NONNA_DATA_DIR`) |
| workspace | `vite.web.config.ts` define `__NONNA_MOCK__`; `--mode mock` → `.tmp/web-mock`, normal → `dist-web`; preview en `4173` | — |

**Producidos:**

| Export | Firma | Usado por |
|---|---|---|
| `src/shared/cloud.ts` → `CLOUD_TABLES` | `["cash_sessions", "comandas", "comanda_lines", "retiros"] as const` (orden de subida) | sync |
| `src/shared/cloud.ts` → `toCloudRow` | `(entity: CloudTable, row: Record<string, unknown>) => Record<string, unknown>` (claves snake_case idénticas a SQLite, sin `synced_at`) | sync, pruebas |
| `src/main/services/sync.ts` | `enqueue(tx, entity, row)`, `backoffMs(attempts)`, `createRestTransport({ url, anonKey, email, password, fetchImpl })`, `flushOnce({ db, transport, now, deviceId, appVersion })`, `getSyncStatus(db)`, `SyncHttpError` | `src/main/ipc.ts` |
| canales `cloud:getConfig`, `cloud:setConfig`, `sync:status`, `sync:run` | `null` → `CloudConfigView` · `CloudConfigInput` → `CloudConfigView` · `null` → `SyncStatus` · `null` → `SyncStatus` | Ajustes, encabezado |
| `src/shared/ipc.ts` | `CloudConfigInput = { url; anonKey; email; password }`; `CloudConfigView = { configured; url; email }`; `SyncStatus = { configured; online; pendingCount; lastSuccessAt; lastError; nextAttemptAt }` | renderer |
| `web/src/data.ts` | `DashboardSource`, `fetchAll`, `createSupabaseSource`, `loadReport(source, period, key)`, `isStale(lastSyncAt, now)` | web |
| `web/src/auth.ts` | `createSupabase`, `signInWithGoogle`, `signOut`, `resolveAccess` → `"signed-out" \| "owner" \| "denied"` | web |
| `web/src/mock.ts` | `MOCK_MARKER = "nonna-mock-session"`, `createMockSource(now)`, `mockState(search)` | web (solo build mock) |

REST que habla la PC (y que imita el servidor falso):
- Token: `POST {url}/auth/v1/token?grant_type=password`, cabeceras `apikey: {anonKey}`, `Content-Type: application/json`, cuerpo `{ "email", "password" }` → `{ access_token, token_type, expires_in, refresh_token }`; reutilizar hasta 60 s antes de vencer.
- Subida: `POST {url}/rest/v1/{tabla}?on_conflict={clave}` con `apikey`, `Authorization: Bearer {access_token}`, `Content-Type: application/json`, `Prefer: resolution=merge-duplicates,return=minimal`, cuerpo = arreglo de filas. `clave` = `id`, o `device_id` para `device_status`.
- 2xx = éxito; 401 → token nuevo una vez y reintento; cualquier otro error o falla de red → `backoffMs(attempts) = min(30 000 × 2^(attempts−1), 1 800 000)` ms.

## Convenciones que muerden en esta área

- **Nunca `service_role`** — ni en el código, ni en pruebas, ni en el bundle web, ni como opción de configuración. La PC usa una cuenta técnica con rol `device`.
- **El outbox se encola dentro de la misma transacción** que el cambio local. Sincronizar nunca bloquea vender y nunca borra datos locales (solo filas del outbox ya subidas).
- **Sin red en las pruebas:** todo contra `127.0.0.1`. La URL `http://127.0.0.1:<puerto>` / `http://localhost:<puerto>` solo se acepta para pruebas; en uso real se exige `https://`.
- **El SQL de la nube es texto que se prueba estáticamente** (`readFileSync` + expresiones regulares). No se ejecuta Postgres; no se instala PGlite ni Docker.
- **`supabase/migrations/0001_nonna_init.sql` no se edita después de aplicado;** cambios futuros en `0002_…`.
- **La web importa de fuera de `web/` solo `src/shared/**` y `src/renderer/src/theme.css`.** El mock entra por `import()` dinámico detrás de `__NONNA_MOCK__`, así `dist-web` no lo contiene.
- **Web solo lectura:** ningún botón que modifique datos (salvo `Entrar con Google`, `Salir`, `Actualizar`).
- **safeStorage:** solo la API asíncrona de Electron 45 (las síncronas `encryptString`/`decryptString` están deprecadas).
- **Git:** nunca `git add -A`, `git init` ni `git reset --hard`.

Reglas completas: `CLAUDE.md`. Reglas por área: `.claude/rules/data-and-sync.md`, `.claude/rules/ui.md`,
`.claude/rules/tests.md`.

---

## Tareas

### `E3-T1` — Esquema de nube, RLS y mapeo

**Depends on:** E1-T6 · **Priority:** p1

Escribir el SQL literal de abajo, `cloud.ts` y una prueba que lee el SQL como texto. `toCloudRow`
convierte la fila camelCase que devuelve drizzle a las columnas snake_case de la tabla (mapeo explícito
por entidad, sin magia: `sessionId` → `session_id`, etc.; `comanda_lines` no tiene `updated_at`). La
prueba extrae el bloque `create table public.<tabla> ( … );` de cada tabla y verifica que cada clave que
devuelve `toCloudRow` para una fila de ejemplo aparece como columna en ese bloque.

**Files**
- `supabase/migrations/0001_nonna_init.sql` — nuevo (literal abajo)
- `src/shared/cloud.ts` — nuevo
- `tests/unit/cloud-sql.test.ts` — nuevo

`supabase/migrations/0001_nonna_init.sql`:

```sql
-- Nonna: esquema de nube (Supabase). Se aplica UNA vez, a mano, en el SQL Editor.
-- Nunca editar después de aplicado: los cambios van en 0002_*.sql.
-- Roles de la app: 'owner' (dueño, lee desde la web) y 'device' (cuenta técnica de la PC, escribe).

-- 1. Quién puede entrar ------------------------------------------------------------------------
create table public.allowed_identities (
  email text primary key check (email = lower(email)),
  role text not null check (role in ('owner', 'device'))
);
alter table public.allowed_identities enable row level security;
-- Sin políticas: nadie la lee por la API. La leen nonna_role() y el hook (security definer).
revoke all on public.allowed_identities from anon, authenticated;

create or replace function public.nonna_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select ai.role
  from public.allowed_identities ai
  where ai.email = lower(coalesce(auth.jwt() ->> 'email', ''))
$$;
revoke all on function public.nonna_role() from public, anon;
grant execute on function public.nonna_role() to authenticated;

-- 2. Tablas espejo de SQLite (mismos nombres de columna) ---------------------------------------
create table public.cash_sessions (
  id uuid primary key,
  business_date date not null,
  opened_at timestamptz not null,
  opening_cents bigint not null check (opening_cents >= 0),
  closed_at timestamptz,
  cash_sales_cents bigint,
  retiros_cents bigint,
  expected_cents bigint,
  counted_cents bigint,
  difference_cents bigint,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);
create index cash_sessions_business_date_idx on public.cash_sessions (business_date);

create table public.comandas (
  id uuid primary key,
  session_id uuid not null references public.cash_sessions (id),
  number integer not null,
  business_date date not null,
  created_at timestamptz not null,
  payment_method text not null check (payment_method in ('efectivo', 'transferencia', 'tarjeta')),
  total_cents bigint not null check (total_cents >= 0),
  voided_at timestamptz,
  void_reason text,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);
create index comandas_business_date_idx on public.comandas (business_date);
create index comandas_session_id_idx on public.comandas (session_id);

create table public.comanda_lines (
  id uuid primary key,
  comanda_id uuid not null references public.comandas (id),
  position integer not null,
  item_id uuid not null,
  item_kind text not null check (item_kind in ('dish', 'drink')),
  item_name text not null,
  item_unit_cents bigint not null,
  garnish_id uuid,
  garnish_name text,
  garnish_unit_cents bigint not null default 0,
  quantity integer not null check (quantity between 1 and 99),
  line_total_cents bigint not null,
  synced_at timestamptz not null default now()
);
create index comanda_lines_comanda_id_idx on public.comanda_lines (comanda_id);

create table public.retiros (
  id uuid primary key,
  session_id uuid not null references public.cash_sessions (id),
  business_date date not null,
  created_at timestamptz not null,
  amount_cents bigint not null check (amount_cents > 0),
  reason text not null,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);
create index retiros_business_date_idx on public.retiros (business_date);

create table public.device_status (
  device_id uuid primary key,
  last_sync_at timestamptz not null,
  app_version text not null,
  pending_count integer not null default 0
);

-- 3. Seguridad por filas: owner y device leen, solo device escribe, nadie borra ---------------
alter table public.cash_sessions enable row level security;
alter table public.comandas enable row level security;
alter table public.comanda_lines enable row level security;
alter table public.retiros enable row level security;
alter table public.device_status enable row level security;

revoke all on public.cash_sessions from anon;
revoke all on public.comandas from anon;
revoke all on public.comanda_lines from anon;
revoke all on public.retiros from anon;
revoke all on public.device_status from anon;

create policy cash_sessions_select on public.cash_sessions for select to authenticated
  using (public.nonna_role() in ('owner', 'device'));
create policy cash_sessions_insert on public.cash_sessions for insert to authenticated
  with check (public.nonna_role() = 'device');
create policy cash_sessions_update on public.cash_sessions for update to authenticated
  using (public.nonna_role() = 'device') with check (public.nonna_role() = 'device');

create policy comandas_select on public.comandas for select to authenticated
  using (public.nonna_role() in ('owner', 'device'));
create policy comandas_insert on public.comandas for insert to authenticated
  with check (public.nonna_role() = 'device');
create policy comandas_update on public.comandas for update to authenticated
  using (public.nonna_role() = 'device') with check (public.nonna_role() = 'device');

create policy comanda_lines_select on public.comanda_lines for select to authenticated
  using (public.nonna_role() in ('owner', 'device'));
create policy comanda_lines_insert on public.comanda_lines for insert to authenticated
  with check (public.nonna_role() = 'device');
create policy comanda_lines_update on public.comanda_lines for update to authenticated
  using (public.nonna_role() = 'device') with check (public.nonna_role() = 'device');

create policy retiros_select on public.retiros for select to authenticated
  using (public.nonna_role() in ('owner', 'device'));
create policy retiros_insert on public.retiros for insert to authenticated
  with check (public.nonna_role() = 'device');
create policy retiros_update on public.retiros for update to authenticated
  using (public.nonna_role() = 'device') with check (public.nonna_role() = 'device');

create policy device_status_select on public.device_status for select to authenticated
  using (public.nonna_role() in ('owner', 'device'));
create policy device_status_insert on public.device_status for insert to authenticated
  with check (public.nonna_role() = 'device');
create policy device_status_update on public.device_status for update to authenticated
  using (public.nonna_role() = 'device') with check (public.nonna_role() = 'device');

-- 4. Vistas de agregados diarios para la web (respetan RLS del que consulta) -------------------
create view public.report_daily_payments with (security_invoker = true) as
  select
    c.business_date,
    c.payment_method,
    count(*)::integer as comandas,
    sum(c.total_cents)::bigint as total_cents
  from public.comandas c
  where c.voided_at is null
  group by c.business_date, c.payment_method;

create view public.report_daily_items with (security_invoker = true) as
  select
    c.business_date,
    l.item_kind as kind,
    l.item_name as name,
    sum(l.quantity)::integer as quantity,
    sum(l.item_unit_cents * l.quantity)::bigint as total_cents
  from public.comanda_lines l
  join public.comandas c on c.id = l.comanda_id
  where c.voided_at is null
  group by c.business_date, l.item_kind, l.item_name
  union all
  select
    c.business_date,
    'garnish'::text as kind,
    l.garnish_name as name,
    sum(l.quantity)::integer as quantity,
    sum(l.garnish_unit_cents * l.quantity)::bigint as total_cents
  from public.comanda_lines l
  join public.comandas c on c.id = l.comanda_id
  where c.voided_at is null and l.garnish_id is not null
  group by c.business_date, l.garnish_name;

create view public.report_daily_retiros with (security_invoker = true) as
  select
    r.business_date,
    count(*)::integer as count,
    sum(r.amount_cents)::bigint as total_cents
  from public.retiros r
  group by r.business_date;

revoke all on public.report_daily_payments from anon;
revoke all on public.report_daily_items from anon;
revoke all on public.report_daily_retiros from anon;

-- 5. Hook "Before User Created": solo se crean usuarios cuyo email está en allowed_identities ---
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_email text := lower(coalesce(event -> 'user' ->> 'email', ''));
begin
  if exists (select 1 from public.allowed_identities ai where ai.email = user_email) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'Esta cuenta no tiene acceso a Nonna.'
    )
  );
end;
$$;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_before_user_created(jsonb) from authenticated, anon, public;
```

`src/shared/cloud.ts` (contrato; implementar exactamente estas formas):

```ts
export const CLOUD_TABLES = ["cash_sessions", "comandas", "comanda_lines", "retiros"] as const;
export type CloudTable = (typeof CLOUD_TABLES)[number];

export type CloudCashSession = { id: string; business_date: string; opened_at: string; opening_cents: number; closed_at: string | null; cash_sales_cents: number | null; retiros_cents: number | null; expected_cents: number | null; counted_cents: number | null; difference_cents: number | null; updated_at: string };
export type CloudComanda = { id: string; session_id: string; number: number; business_date: string; created_at: string; payment_method: string; total_cents: number; voided_at: string | null; void_reason: string | null; updated_at: string };
export type CloudComandaLine = { id: string; comanda_id: string; position: number; item_id: string; item_kind: string; item_name: string; item_unit_cents: number; garnish_id: string | null; garnish_name: string | null; garnish_unit_cents: number; quantity: number; line_total_cents: number };
export type CloudRetiro = { id: string; session_id: string; business_date: string; created_at: string; amount_cents: number; reason: string; updated_at: string };
export type CloudDeviceStatus = { device_id: string; last_sync_at: string; app_version: string; pending_count: number };

// toCloudRow(entity, row): fila camelCase de drizzle → objeto con las claves de arriba (sin synced_at).
```

**Acceptance**

1. **WHEN** `pnpm test tests/unit/cloud-sql.test.ts` statically parses `supabase/migrations/0001_nonna_init.sql` **THE SYSTEM SHALL** find a `create table public.<name>` for every table in `CLOUD_TABLES` plus `device_status` and `allowed_identities`, each with `enable row level security`.
2. **WHEN** the same test maps one sample local row per entity through `toCloudRow` **THE SYSTEM SHALL** find every resulting column name declared in that table's `create table` block.
3. **WHEN** the SQL text is scanned **THE SYSTEM SHALL** find no `grant` to `anon`, no `delete` policy, a `select` policy per table checking `public.nonna_role() in ('owner', 'device')`, and `insert` and `update` policies checking `public.nonna_role() = 'device'`.
4. **WHEN** the SQL text is scanned **THE SYSTEM SHALL** find `public.hook_before_user_created(event jsonb)` returning a `jsonb` error with `http_code` 403 for emails not in `allowed_identities`, `grant execute` on it to `supabase_auth_admin` and `revoke execute` from `authenticated, anon, public`.
5. **WHEN** the SQL text is scanned **THE SYSTEM SHALL** find the views `report_daily_payments`, `report_daily_items` and `report_daily_retiros`, each declared `with (security_invoker = true)`, and every view reading `comandas` filtering `voided_at is null`.

**Verify**

```bash
pnpm test tests/unit/cloud-sql.test.ts
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -- .
git commit -m "E3-T1 nonna paso 13: esquema de nube, RLS y mapeo" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-13-cloud-schema
```

Rollback: `git checkout nonna-12-backup -- .` desde `nonna/`. Nunca `git reset --hard`.

### `E3-T2` — Motor de sincronización con outbox

**Depends on:** E2-T6, E3-T1 · **Priority:** p1

`sync.ts` sin `electron`. `enqueue(tx, entity, row)` inserta en `outbox` `{ entity, entity_id: row.id,
payload: JSON.stringify(toCloudRow(entity, row)), created_at }` usando el `tx` de la transacción del
cambio. `backoffMs(attempts) = Math.min(30_000 * 2 ** (attempts - 1), 1_800_000)`. `type SyncTransport =
{ upsert(table: string, rows: object[], conflictKey: string): Promise<void> }`; `createRestTransport`
implementa el REST de arriba con token cacheado, 401 → token nuevo y un reintento, error
`SyncHttpError` con `status`; nunca acepta ni usa `service_role`. `flushOnce`: toma filas con
`next_attempt_at` nulo o ≤ `now` (máx. 500, por `id`), colapsa por (`entity`, `entity_id`) quedándose
con el payload de mayor `id`, sube por entidad en el orden de `CLOUD_TABLES`; si todo sale bien borra
esas filas, hace upsert de `device_status` (`conflictKey` `device_id`, `pending_count` restante) y guarda
`sync.lastSuccessAt`; si falla, incrementa `attempts`, guarda `last_error`, `next_attempt_at = now +
backoffMs(attempts)` en todas las filas tomadas y `sync.lastError`, y devuelve sin lanzar. Editar
`cash.ts` (`openSession`, `closeSession` → `cash_sessions`; `createRetiro` → `retiros`) y `comandas.ts`
(`createComanda` → comanda + cada línea; `voidComanda` → comanda) para encolar dentro de sus
transacciones. `fake-supabase.ts`: `startFakeSupabase({ anonKey, email, password })` →
`{ url, rows(table), requests, failNext(count, status), close() }`; `node:http` en `127.0.0.1` puerto 0;
`POST /auth/v1/token?grant_type=password` valida `apikey` y credenciales y responde
`{ access_token: "fake-token", token_type: "bearer", expires_in: 3600, refresh_token: "fake-refresh" }`;
`POST /rest/v1/<tabla>?on_conflict=<clave>` exige `Authorization: Bearer fake-token` y `Prefer` con
`resolution=merge-duplicates`, guarda por clave y responde 201 sin cuerpo.

**Files**
- `src/main/services/sync.ts` — nuevo
- `src/main/services/cash.ts` — editar: `enqueue` en sus transacciones
- `src/main/services/comandas.ts` — editar: `enqueue` en sus transacciones
- `tests/helpers/fake-supabase.ts` — nuevo
- `tests/unit/sync.test.ts` — nuevo

**Acceptance**

1. **WHEN** a comanda is created, a retiro registered, a session closed or a comanda voided **THE SYSTEM SHALL** insert the corresponding `outbox` rows in the same transaction as the change.
2. **WHEN** `flushOnce` runs against the local fake Supabase server with valid device credentials **THE SYSTEM SHALL** upsert every pending row with `on_conflict=id` and `Prefer: resolution=merge-duplicates,return=minimal`, empty the outbox, and write `sync.lastSuccessAt`.
3. **WHEN** the same rows are flushed twice **THE SYSTEM SHALL** leave the fake server holding one row per `id` with the latest payload.
4. **WHEN** the fake server answers 503 **THE SYSTEM SHALL** keep every outbox row, increment `attempts`, store `last_error`, and set `next_attempt_at` to `now + backoffMs(attempts)`.
5. **WHEN** rows for several entities are pending **THE SYSTEM SHALL** send `cash_sessions` before `comandas`, `comandas` before `comanda_lines`, and `comanda_lines` before `retiros`.
6. **WHEN** the fake server answers 401 to an upsert **THE SYSTEM SHALL** request a new token once and retry, and no request SHALL carry the text `service_role`.

**Verify**

```bash
pnpm test tests/unit/sync.test.ts
pnpm test tests/unit/cash.test.ts
pnpm test tests/unit/comandas.test.ts
pnpm typecheck
pnpm lint
pnpm build
```

**Checkpoint**

```bash
git add -- .
git commit -m "E3-T2 nonna paso 14: motor de sincronizacion con outbox" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-14-sync-engine
```

Rollback: `git checkout nonna-13-cloud-schema -- .` desde `nonna/`.

### `E3-T3` — Ajustes: nube, sincronización y copias

**Depends on:** E2-T5, E3-T2 · **Priority:** p1

Cifrado: un adaptador `SecretBox { encrypt(text): Promise<Buffer>; decrypt(bytes): Promise<string> }`
sobre la **API asíncrona** de `safeStorage` de Electron 45. Los nombres exactos de esos métodos se leen
del archivo de tipos instalado: `grep -n "Async" node_modules/electron/electron.d.ts` (sección
`SafeStorage`); no usar `encryptString`/`decryptString` síncronas. Si
`safeStorage.isEncryptionAvailable()` es `false`, `cloud:setConfig` devuelve
`SECURE_STORAGE_UNAVAILABLE`. `cloud:setConfig` valida con zod (`url` `https://…`, o
`http://127.0.0.1:<puerto>` / `http://localhost:<puerto>` solo para pruebas; `anonKey` 1..2000; `email`
válido; `password` 1..200), guarda `cloud.url`, `cloud.anonKey`, `cloud.email` en texto y
`cloud.passwordEnc` en base64, y dispara un `flushOnce`. `cloud:getConfig` nunca devuelve contraseña ni
clave. Bucle en `src/main/ipc.ts`: si está configurado y `net.isOnline()`, `flushOnce` cada 60 s y 2 s
después de cada `comanda:create`, `comanda:void`, `session:open`, `session:close`, `retiro:create`;
nunca dos a la vez; `device.id` (UUID) se crea la primera vez. `SettingsScreen`: sección `Nube` (campos
`URL del proyecto`, `Clave pública`, `Email de la cuenta del equipo`, `Contraseña de la cuenta del
equipo`, botón `Guardar`; `Pendientes: N`, último error y `Sincronizar ahora`), sección `Copias de
seguridad` (carpeta, última copia, `Copiar ahora`, `Abrir carpeta`) y sección `Apariencia` con el
botón de tema. Encabezado de `App.tsx`: `Última sincronización: dd/mm/aaaa hh:mm` o `Última
sincronización: nunca` (de `sync:status`, cada 30 s). El e2e arranca `startFakeSupabase` de
`../helpers/fake-supabase.ts` en el proceso de la prueba y, tras cerrar la app, abre `nonna.db` de la
carpeta de datos con better-sqlite3 para revisar `settings`.

**Files**
- `src/shared/ipc.ts` — editar: `CloudConfigInput`, `CloudConfigView`, `SyncStatus` y canales `cloud:getConfig`, `cloud:setConfig`, `sync:status`, `sync:run`
- `src/main/ipc.ts` — editar: `SecretBox`, handlers y bucle de sincronización
- `src/renderer/src/screens/SettingsScreen.tsx` — nuevo
- `src/renderer/src/App.tsx` — editar: indicador de última sincronización y SettingsScreen
- `tests/e2e/desktop.settings.spec.ts` — nuevo

**Acceptance**

1. **WHEN** the user saves URL, clave pública, email and contraseña of the device account in Ajustes **THE SYSTEM SHALL** store the password only as `safeStorage`-encrypted bytes, so no `settings` value in the database file equals the plaintext password.
2. **WHEN** a comanda exists and the user presses `Sincronizar ahora` with the URL pointing at the local fake Supabase server **THE SYSTEM SHALL** deliver the comanda and its lines to the fake server and show `Última sincronización` with today's date in the header.
3. **WHEN** the fake server is stopped and the user sells **THE SYSTEM SHALL** save the comanda locally, show `Pendientes:` with a count above 0 in Ajustes, and show no error on Vender.
4. **WHEN** the user presses `Copiar ahora` under `Copias de seguridad` **THE SYSTEM SHALL** create today's `nonna-YYYY-MM-DD.db` inside `<data dir>/backups`.
5. **WHEN** cloud sync was never configured **THE SYSTEM SHALL** show `Última sincronización: nunca` in the header.

**Verify**

```bash
pnpm typecheck
pnpm lint
pnpm build
pnpm test:e2e tests/e2e/desktop.settings.spec.ts
```

**Checkpoint**

```bash
git add -- .
git commit -m "E3-T3 nonna paso 15: ajustes, nube, sincronizacion y copias" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-15-settings-ui
```

Rollback: `git checkout nonna-14-sync-engine -- .` desde `nonna/`.

### `E3-T4` — Datos y acceso del tablero web

**Depends on:** E2-T4, E3-T1 · **Priority:** p1

`env.d.ts`: `declare const __NONNA_MOCK__: boolean;`. `data.ts`: `type DashboardSource = {
dailyPayments(from, to): Promise<DailyPaymentRow[]>; dailyItems(from, to): Promise<DailyItemRow[]>;
dailyRetiros(from, to): Promise<DailyRetiroRow[]>; closings(from, to): Promise<CashSession[]>;
comandas(date): Promise<Comanda[]>; deviceStatus(): Promise<{ lastSyncAt: string | null }> }`;
`fetchAll(fetchPage)` pagina de a 1000 (`fetchPage(from, to)` → `{ data, error }`) hasta recibir menos de
1000; `createSupabaseSource(client)` lee las vistas `report_daily_*`, `cash_sessions` cerradas por
`business_date`, `comandas` con `comanda_lines(*)` y `device_status` (máximo `last_sync_at`),
convirtiendo snake_case a los tipos compartidos; `loadReport(source, period, key)` usa `rangeFor` y
`buildReport` de `src/shared/reports.ts`; `isStale(lastSyncAt, now)` es `true` si es `null` o tiene más
de 24 h. `auth.ts`: `createSupabase(url, anonKey)` (`persistSession: true`, `autoRefreshToken: true`,
`detectSessionInUrl: true`, `flowType: "pkce"`); `signInWithGoogle(client)` (`redirectTo:
window.location.origin`); `signOut(client)`; `resolveAccess(client: { getSession(): Promise<boolean>;
role(): Promise<string | null> })` → `"signed-out" | "owner" | "denied"` (el adaptador real usa
`auth.getSession()` y `rpc("nonna_role")`). `mock.ts`: `MOCK_MARKER = "nonna-mock-session"`;
`createMockSource(now)` con comandas de hoy (`businessDateOf(now)`) en los tres medios, una anulada con
el ítem "Plato anulado de prueba", líneas con y sin guarnición, un retiro y un cierre, calculando sus
filas diarias excluyendo anuladas igual que las vistas; `mockState(search)` interpreta
`?estado=sin-sesion`, `?estado=sin-acceso`, `?estado=desactualizado` (última sync hace 3 días) y por
defecto `owner` con última sync = ahora.

**Files**
- `web/src/data.ts` — nuevo
- `web/src/auth.ts` — nuevo
- `web/src/mock.ts` — nuevo
- `web/src/env.d.ts` — nuevo
- `tests/unit/web-data.test.ts` — nuevo

**Acceptance**

1. **WHEN** `loadReport` runs over the mock source for today **THE SYSTEM SHALL** return a report whose `totalCents` equals the sum of `byPayment` totals and the sum of `items` totals, built with the same `buildReport` the desktop uses.
2. **WHEN** the mock source includes the voided comanda with item "Plato anulado de prueba" **THE SYSTEM SHALL** leave that item out of the report items.
3. **WHEN** `fetchAll` reads a fake paged source holding more rows than one 1000-row page **THE SYSTEM SHALL** return every row exactly once.
4. **WHEN** `resolveAccess` gets no session, a session whose role is `owner`, or one whose role is anything else **THE SYSTEM SHALL** return `signed-out`, `owner` or `denied` respectively.
5. **WHEN** `isStale` receives a last sync older than 24 hours or `null` **THE SYSTEM SHALL** return `true`, and `false` for one 1 hour old.

**Verify**

```bash
pnpm test tests/unit/web-data.test.ts
pnpm typecheck
pnpm lint
```

**Checkpoint**

```bash
git add -- .
git commit -m "E3-T4 nonna paso 16: datos y acceso del tablero web" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-16-web-data
```

Rollback: `git checkout nonna-15-settings-ui -- .` desde `nonna/`.

### `E3-T5` — Interfaz del tablero web

**Depends on:** E3-T4 · **Priority:** p1

`main.tsx`: importa `./styles.css`; aplica `dark` si `prefers-color-scheme: dark`; si `__NONNA_MOCK__`,
importa dinámicamente `./mock.ts` (así la compilación normal no lo incluye); si no, lee
`import.meta.env.VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` y, si faltan, muestra `Falta configurar
la conexión`; monta `<App source=… access=… />`. `App.tsx`: `signed-out` → solo el botón `Entrar con
Google`; `denied` → `Esta cuenta no tiene acceso` + `Salir`; `owner` → encabezado `Ventas` (h1),
`Última sincronización: dd/mm/aaaa hh:mm` (o `nunca`) y, si `isStale`, `Los datos pueden estar
desactualizados` (`text-warning`); pestañas `Día`/`Mes`/`Año` con selector; tarjetas Total, `Efectivo`,
`Transferencia`, `Tarjeta`, `Retiros`; tabla de ítems; `Cierres de caja`; `Comandas` (solo en Día) con
número, hora, medio, total e insignia `Anulada`; botones `Actualizar` y `Salir`. Una columna en el
celular, ancho máximo 960 px, sin scroll horizontal a 320 px; solo lectura.

**Files**
- `web/src/main.tsx` — nuevo
- `web/src/App.tsx` — nuevo
- `tests/e2e/web.dashboard.spec.ts` — nuevo

**Acceptance**

1. **WHEN** the mock build is served and `/` is opened at 390×844 **THE SYSTEM SHALL** show the heading `Ventas`, the day total, the three payment methods, `Retiros`, `Cierres de caja` and `Comandas`, with `scrollWidth` not greater than `clientWidth`.
2. **WHEN** the user switches to `Mes` and to `Año` **THE SYSTEM SHALL** show the total for that period.
3. **WHEN** `/?estado=sin-sesion` is opened **THE SYSTEM SHALL** show the button `Entrar con Google` and no sales data, and WHEN `/?estado=sin-acceso` is opened THE SYSTEM SHALL show `Esta cuenta no tiene acceso`.
4. **WHEN** `/?estado=desactualizado` is opened **THE SYSTEM SHALL** show the warning `Los datos pueden estar desactualizados` next to `Última sincronización`.
5. **WHEN** `pnpm web:build` runs **THE SYSTEM SHALL** write `dist-web/index.html` and the output SHALL not contain the mock marker `nonna-mock-session`.

**Verify**

```bash
pnpm typecheck
pnpm lint
pnpm test:e2e:web tests/e2e/web.dashboard.spec.ts
pnpm web:build
test -f dist-web/index.html
status=0; grep -rq "nonna-mock-session" dist-web || status=$?; test "$status" -eq 1
```

La última línea sale 0 solo si `grep` devuelve 1 (sin marcador); 2 (error de `grep`) falla el gate.

**Checkpoint**

```bash
git add -- .
git commit -m "E3-T5 nonna paso 17: interfaz del tablero web" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-17-web-ui
```

Rollback: `git checkout nonna-16-web-data -- .` desde `nonna/`.

### `E3-T6` — Instalador y guías

**Depends on:** E3-T3, E3-T5 · **Priority:** p1

`docs/instalacion.md`: guía en castellano para el instalador/dueño con exactamente estas secciones `##`:
`## Instalar` (copiar `release/nonna-setup-1.0.0.exe` a la PC, doble clic; instala por usuario en
`%LOCALAPPDATA%\Programs`, sin admin), `## Aviso de SmartScreen` ("Windows protegió su PC" → `Más
información` → `Ejecutar de todas formas`; esperado por no estar firmado), `## Configurar la nube`
(Ajustes → Nube con los datos de la cuenta técnica; probar `Sincronizar ahora`), `## Copias de
seguridad` (`%APPDATA%\Nonna\backups`; copiar una a un pendrive cada semana), `## Reinstalar una
versión nueva` (cerrar Nonna, ejecutar el instalador nuevo encima; los datos en `%APPDATA%\Nonna` se
conservan). `docs/puesta-en-marcha.md`: checklist operativa con casillas — términos de uso de Supabase y
Cloudflare; crear el proyecto Supabase (región `sa-east-1`) y pegar
`supabase/migrations/0001_nonna_init.sql` en el SQL Editor; `insert into public.allowed_identities
(email, role) values ('<email Google del dueño>', 'owner'), ('<email de la cuenta técnica>', 'device');`
con los emails reales en minúscula; habilitar el hook *Before User Created* (Postgres,
`public.hook_before_user_created`); cliente OAuth "Aplicación web" en Google Cloud con redirección
`https://<ref-del-proyecto>.supabase.co/auth/v1/callback` y proveedor Google en Supabase; crear la
cuenta técnica en Authentication › Users (*Auto confirm*); prueba de RLS en vivo (la PC sincroniza;
una cuenta Google ajena ve `Esta cuenta no tiene acceso` y no queda creada); `.env` con
`VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`, `pnpm exec wrangler login` y `pnpm deploy:web` (lo hace
una persona, nunca el build); Site URL y Redirect URLs con la URL `workers.dev`; wifi de la PC o anclaje
USB desde el celular; Windows 10/11 x64 y hora automática; cómo reactivar un proyecto Supabase pausado
(Dashboard › *Restore*). Los textos entre `<…>` de esa guía son los valores que completa el dueño.
Después, generar el instalador con `pnpm dist` (no ejecutarlo en la máquina de build: instalarlo es un
paso manual de §20.1 en la PC del local).

**Files**
- `docs/instalacion.md` — nuevo
- `docs/puesta-en-marcha.md` — nuevo

**Acceptance**

1. **WHEN** `pnpm dist` runs **THE SYSTEM SHALL** exit 0 and write `release/nonna-setup-1.0.0.exe`.
2. **WHEN** `./release/win-unpacked/Nonna.exe --smoke` runs after `pnpm dist` **THE SYSTEM SHALL** exit 0 and write `db=ok` and `ui=ok` on the `NONNA_SMOKE_OK` line of `.tmp/smoke/smoke.txt`.
3. **WHEN** `pnpm test` and `pnpm test:e2e` run on the final tree **THE SYSTEM SHALL** exit 0 with 0 failed tests.
4. **WHEN** `docs/instalacion.md` is scanned **THE SYSTEM SHALL** contain the lines `## Instalar`, `## Aviso de SmartScreen`, `## Configurar la nube`, `## Copias de seguridad` and `## Reinstalar una versión nueva`.

**Verify**

```bash
pnpm dist
test -f release/nonna-setup-1.0.0.exe
rm -f .tmp/smoke/smoke.txt
./release/win-unpacked/Nonna.exe --smoke
grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt
pnpm test
pnpm test:e2e
grep -qx "## Instalar" docs/instalacion.md
grep -qx "## Aviso de SmartScreen" docs/instalacion.md
grep -qx "## Configurar la nube" docs/instalacion.md
grep -qx "## Copias de seguridad" docs/instalacion.md
grep -qx "## Reinstalar una versión nueva" docs/instalacion.md
```

**Checkpoint**

```bash
git add -- .
git commit -m "E3-T6 nonna paso 18: instalador y guias" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-18-installer
```

Rollback: `git checkout nonna-17-web-ui -- .` desde `nonna/`.

---

## Aceptación de la épica

La épica está hecha cuando todas sus tareas están `done` **y**:

1. **WHEN** the global gate runs (`pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm test:e2e:web`) **THE SYSTEM SHALL** exit 0 on every command without any cloud account, secret or Docker.
2. **WHEN** the fake Supabase server rejects requests **THE SYSTEM SHALL** keep selling locally and keep every change in the outbox until a later flush succeeds.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm build && pnpm test:e2e && pnpm test:e2e:web
```

Desde la raíz del proyecto. El criterio 2 lo deciden `tests/unit/sync.test.ts` (503 → filas
conservadas) y `tests/e2e/desktop.settings.spec.ts` (servidor detenido → venta guardada).

## Trampas

- **Agregar `service_role` "para probar"** — prohibido en cualquier forma; el servidor falso acepta la cuenta técnica.
- **Ejecutar `supabase start`, Docker, `wrangler deploy` o `pnpm deploy:web`** — el build corre sin cuentas; están denegados en `.claude/settings.json`.
- **Importar `mock.ts` estáticamente en la web** — el marcador `nonna-mock-session` terminaría en `dist-web` y el gate de E3-T5 falla. Solo `import()` dentro de `if (__NONNA_MOCK__)`.
- **Encolar fuera de la transacción** — un corte de luz entre el cambio y el `enqueue` perdería la subida; `enqueue` recibe el `tx`.
- **Subir comanda_lines antes que comandas** — las claves foráneas de la nube lo rechazan; respetar `CLOUD_TABLES`.
- **Usar `encryptString` síncrono** — está deprecado en Electron 45; buscar los nombres asíncronos en `electron.d.ts`.
- **Guardar la contraseña en texto** — `cloud.passwordEnc` es base64 de bytes cifrados; el e2e lo comprueba leyendo `nonna.db`.
- **`pnpm test:e2e` después de `pnpm dist` sin rebuild** — `pnpm dist` ya corre `electron-vite build`, así `out/` está al día.

## Antes de seguir

- [ ] Todas las tareas de esta épica están `done` en `tasks.json` — ninguna `in_progress`.
- [ ] Pasaron todos los comandos `verify` de cada tarea, no solo el primero.
- [ ] No se editó ningún comando `verify` ni se salteó uno porque faltara un archivo.
- [ ] **Cada tarea tiene su tag** — `git tag -l 'nonna-*'` lista `nonna-13-cloud-schema` … `nonna-18-installer`.
- [ ] El gate pasa limpio desde la raíz del proyecto.
- [ ] Cada contrato "Producido" existe con la firma indicada.
- [ ] No se modificó ningún archivo fuera del subárbol.
- [ ] `.env.example` ya trae `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (vacías); esta épica no agrega otras.
- [ ] Un commit por tarea, con el id de la tarea al principio del mensaje, seguido de su tag.
- [ ] Después de la épica: correr el gate global de `blueprint.md` §20.1 y entregar `docs/puesta-en-marcha.md` al dueño.
