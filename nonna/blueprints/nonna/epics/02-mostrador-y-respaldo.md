# Epic 02: Mostrador y respaldo

> Al terminar el mostrador funciona de punta a punta sin internet: abrir caja, vender con guarnición,
> retirar, cerrar, buscar y anular comandas, ver informes de día/mes/año, alternar modo oscuro, y la
> base se copia sola cada día.

| | |
|---|---|
| **Epic id** | `02-mostrador-y-respaldo` |
| **Tasks** | `E2-T1` … `E2-T6` |
| **Depends on** | `01-base-y-ventas` |
| **Unlocks** | `03-nube-y-entrega` (E3-T3 en adelante) |
| **Parallel with** | ninguno (comparte `src/renderer/src/App.tsx`, `src/shared/ipc.ts` y `src/main/ipc.ts`) |

No hace falta ningún otro archivo para completar esta épica. Todo lo de abajo se repite a propósito.

---

## Stack

Electron 45.6.1 (trae Node 24.23.0) · React 19 · TypeScript ~6.0.3 · Vite 8 + electron-vite 6 ·
Tailwind 4 · SQLite con better-sqlite3 13 + Drizzle ORM 0.45 · zod 4 · Vitest 5 + Playwright 1.65 ·
Biome 2.6.
Gestor: `pnpm` (12.x; `packageManager` fija 12.26.0; **no hay corepack**). Runtime fijado en `.nvmrc`
(`24`). Las versiones están en `pnpm-lock.yaml` — leerlo, nunca adivinar.

| Tarea | Comando |
|---|---|
| App en desarrollo | `pnpm dev` |
| Typecheck | `pnpm typecheck` |
| Lint | `pnpm lint` (falla también con advertencias) |
| Prueba (un archivo) | `pnpm test tests/unit/reports.test.ts` |
| Compilar | `pnpm build` (obligatorio antes de cada e2e de escritorio) |
| E2E de escritorio (un archivo) | `pnpm test:e2e tests/e2e/desktop.cash.spec.ts` |
| Smoke | `rm -f .tmp/smoke/smoke.txt` y luego `pnpm smoke` y `grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt` |
| Servicios locales | ninguno |

**Gate:** `pnpm typecheck && pnpm lint && pnpm test` pasa antes de marcar cualquier tarea como hecha.

Todos los comandos desde la raíz del proyecto `nonna/`, en Git Bash. Sin cuentas ni secretos.

## Subárbol de directorios

```
src/
  shared/
    ipc.ts                       # existe — editar (E2-T4 report:get, E2-T6 backup:*)
    reports.ts                   # NUEVO (E2-T4) — buildReport, tipos de filas diarias (lo usa también la web)
    money.ts  dates.ts  cart.ts  # existen, solo lectura
  main/
    ipc.ts                       # existe — editar (E2-T4, E2-T6)
    services/reports.ts          # NUEVO (E2-T4)
    services/backup.ts           # NUEVO (E2-T6)
    services/menu.ts  cash.ts  comandas.ts   # existen, solo lectura
    db/schema.ts  db/client.ts   # existen, solo lectura
  renderer/src/
    App.tsx                      # existe — editar (E2-T1, E2-T2, E2-T3, E2-T5)
    screens/CashScreen.tsx       # NUEVO (E2-T1)
    screens/SellScreen.tsx       # NUEVO (E2-T2)
    components/CartPanel.tsx     # NUEVO (E2-T2)
    screens/HistoryScreen.tsx    # NUEVO (E2-T3)
    screens/ReportsScreen.tsx    # NUEVO (E2-T5)
    screens/MenuScreen.tsx       # existe, solo lectura
tests/
  e2e/fixtures.ts                # existe (workspace) — test, expect, invoke, launchApp, firstPage
  e2e/desktop.cash.spec.ts       # E2-T1
  e2e/desktop.sell.spec.ts       # E2-T2
  e2e/desktop.history.spec.ts    # E2-T3
  unit/reports.test.ts           # E2-T4
  e2e/desktop.reports.spec.ts    # E2-T5
  e2e/desktop.theme.spec.ts      # E2-T5
  unit/backup.test.ts            # E2-T6
```

Fuera de este subárbol no hay nada que tocar. Si una tarea parece exigir otro archivo, parar y reportar.

## Modelo de datos tocado acá

Solo lectura del esquema existente (no hay migraciones en esta épica).

| Entidad | Campos que se leen | Notas |
|---|---|---|
| `comandas` | `business_date`, `created_at`, `payment_method`, `total_cents`, `voided_at` | informes y totales excluyen `voided_at is not null` |
| `comanda_lines` | `item_kind`, `item_name`, `item_unit_cents`, `garnish_name`, `garnish_unit_cents`, `quantity` | cada línea aporta su plato/bebida y, si tiene, su guarnición como ítem `garnish` |
| `retiros` | `business_date`, `amount_cents` | por día |
| `cash_sessions` | todas las columnas de cierre | cierres = sesiones con `closed_at` dentro del rango (por `business_date`) |

`business_date` es la fecha local de **apertura de la sesión**: una comanda de las 00:40 de una sesión
abierta el día 5 cuenta en el día 5.

## Contratos

**Consumidos** — ya existen (épica 01), no reconstruir:

| De | Interfaz | Garantía |
|---|---|---|
| 01 | `window.nonna.invoke(canal, entrada)` → `Promise<Result<T>>` | nunca lanza; `result.ok === false` trae `error.code` y `error.message` en castellano |
| 01 | canales `menu:*`, `session:current`, `session:open`, `session:close`, `session:list`, `retiro:create`, `retiro:list`, `comanda:create`, `comanda:list`, `comanda:get`, `comanda:void` | entradas y salidas de abajo |
| 01 | `src/shared/money.ts` → `formatCents(cents)`, `parsePesos(text)` | `$ 1.234,50`; `null` si inválido |
| 01 | `src/shared/dates.ts` → `businessDateOf`, `rangeFor(period, key)`, `isClockBehind(now, latestIso)`, `formatDateTime`, `formatTime` | sin `Intl` |
| 01 | `src/shared/cart.ts` → `addToCart`, `changeQuantity`, `removeLine`, `cartTotalCents`, `lineTotalCents` | puros |
| 01 | `src/main/services/{menu,cash,comandas}.ts` | firmas `(db, input: unknown, now: Date) => Result<T>` |
| 01 | `openDatabase(file, migrationsFolder)` → `{ db, sqlite, close }` | `":memory:"` en pruebas, con carpeta `"drizzle"` |
| workspace | `src/renderer/src/main.tsx` | aplica `dark` en `<html>` si `localStorage["nonna.theme"] === "dark"` antes de montar |

Entradas de los canales consumidos: `session:open` `{ openingCents }` · `session:close`
`{ countedCents }` · `retiro:create` `{ amountCents, reason }` · `retiro:list` `{ sessionId }` ·
`comanda:create` `{ paymentMethod, lines: { itemId, garnishId, quantity }[] }` · `comanda:list`
`{ fromDate, toDate, query, paymentMethod, includeVoided, limit, offset }` → `{ items, total }` ·
`comanda:void` `{ id, reason }` · `menu:create` `{ kind, name, priceCents }` · `menu:list`
`{ includeInactive }`. `SessionSummary = { session, byPayment: Record<PaymentMethod, number>,
retirosCents, expectedCashCents, comandasCount }`.

**Producidos** — la épica 03 depende exactamente de estas firmas:

| Export | Firma | Usado por |
|---|---|---|
| `src/shared/reports.ts` → tipos | `ReportPeriod = "day" \| "month" \| "year"`; `DailyPaymentRow { businessDate; paymentMethod; comandas; totalCents }`; `DailyItemRow { businessDate; kind: MenuKind; name; quantity; totalCents }`; `DailyRetiroRow { businessDate; count; totalCents }`; `ReportItem { kind; name; quantity; totalCents }`; `Report { period; key; from; to; totalCents; comandasCount; byPayment: Record<PaymentMethod, { comandas; totalCents }>; items: ReportItem[]; retiros: { count; totalCents }; closings: CashSession[] }` | 03 (web) |
| `src/shared/reports.ts` → `buildReport` | `(args: { period: ReportPeriod; key: string; payments: DailyPaymentRow[]; items: DailyItemRow[]; retiros: DailyRetiroRow[]; closings: CashSession[] }) => Report` | 03 (web) |
| canal `report:get` | `{ period, key }` → `Report` · `VALIDATION` | renderer |
| `src/main/services/backup.ts` | `BACKUP_RETENTION = 30`; `backupFileName(d: Date)`; `runDailyBackup({ sqlite, backupDir, now })`; `runManualBackup({ sqlite, backupDir, now })`; `getBackupStatus(backupDir)` | 03 (Ajustes) |
| canales `backup:status`, `backup:run`, `backup:openFolder` | `null` → `BackupStatus` / `BackupStatus` / `{ opened }` | 03 (Ajustes) |
| `src/shared/ipc.ts` → `BackupStatus` | `{ dir: string; latestFile: string \| null; latestAt: string \| null; count: number }` | 03 |
| `App.tsx` → botón de tema | `Modo oscuro` / `Modo claro` (`aria-pressed`), clave `localStorage` `nonna.theme` = `"dark"` \| `"light"` | 03 (Ajustes reutiliza el botón) |

## Convenciones que muerden en esta área

- **Botones grandes:** acciones principales ≥ 56 px de alto, navegación y pestañas ≥ 48 px, mosaicos de producto ≥ 96 px; nada debajo de 44 × 44 px.
- **Solo clases de token** (`bg-primary`, `text-primary-fg`, `bg-surface`, `border-border`, `text-fg-muted`, `text-destructive`, `text-success`, `text-warning`, `rounded-control`, `rounded-card` (Tailwind 4 las genera desde `--radius-control` / `--radius-card`), `text-title`, `text-display`). Ningún hex ni `px` arbitrario en componentes.
- **Montos:** entrada con `parsePesos`, salida con `formatCents`. Fechas con `src/shared/dates.ts`. Sin `Intl`.
- **Cada pantalla asíncrona** tiene carga (`Cargando…`), vacío (texto explícito) y error (mensaje + `Reintentar`). Siempre manejar `result.ok === false` mostrando `error.message`.
- **Formularios:** `<label>` asociado a cada input; errores como texto con `role="alert"`; todo `<button>` con `type`. Diálogos con `role="dialog"`, `aria-modal="true"` y cierre con Escape.
- **Avisos** (comanda guardada) en una región `aria-live="polite"`.
- **Componentes ≤ 250 líneas**, uno exportado por archivo.
- **E2E:** localizar por rol y nombre accesible; `data-testid` solo para montos; preparar datos con `invoke(page, canal, entrada)` de `./fixtures.ts`; cada prueba tiene su carpeta de datos (`NONNA_DATA_DIR`). Los specs no importan `src/`. Nunca `.only`/`.skip`.
- **Servicios sin `electron`;** `shell.openPath` y `app.getPath` solo en `src/main/ipc.ts`.
- **Git:** nunca `git add -A`, `git init` ni `git reset --hard`.

Reglas completas: `CLAUDE.md`. Reglas por área: `.claude/rules/ui.md`, `.claude/rules/tests.md`,
`.claude/rules/data-and-sync.md` (en la raíz del proyecto).

---

## Tareas

### `E2-T1` — Pantalla Caja

**Depends on:** E1-T4, E1-T5 · **Priority:** p0

Caja cerrada: campo `Fondo inicial` (acepta `0`) y botón `Abrir caja`. Abierta: texto `Caja abierta`,
fecha comercial, tarjetas `Efectivo`, `Transferencia`, `Tarjeta` (`data-testid` `total-efectivo`,
`total-transferencia`, `total-tarjeta`), `Efectivo esperado` (`data-testid="efectivo-esperado"`),
lista de retiros (hora con `formatTime` + motivo + monto), botón `Retiro` que abre un diálogo con
`Monto` y `Motivo` (motivo vacío → `Ingresá un motivo`, sin llamar al main), y `Cerrar caja` que pide
`Contado` y muestra `Esperado $ …`, `Contado $ …`, `Diferencia $ …` (en `text-destructive` si es
negativa) antes de `Confirmar cierre`. Toda la data sale de `session:current` (refrescar tras cada
acción); la diferencia mostrada antes de confirmar es `contado − expectedCashCents`.

**Files**
- `src/renderer/src/screens/CashScreen.tsx` — nuevo
- `src/renderer/src/App.tsx` — editar: monta CashScreen en `Caja`
- `tests/e2e/desktop.cash.spec.ts` — nuevo

**Acceptance**

1. **WHEN** no session is open and the user enters fondo inicial `0` and presses `Abrir caja` **THE SYSTEM SHALL** show the status text `Caja abierta` and totals of `$ 0,00` for `Efectivo`, `Transferencia` and `Tarjeta`.
2. **WHEN** the user registers a `Retiro` of `1.500` with motivo `Compra de pan` on a session opened with fondo `2.000` **THE SYSTEM SHALL** list it with its time and reason and lower `Efectivo esperado` to `$ 500,00`.
3. **WHEN** the user submits a retiro with an empty motivo **THE SYSTEM SHALL** show the error text `Ingresá un motivo` and add no retiro.
4. **WHEN** the user presses `Cerrar caja` and enters `0` contado on a session with fondo `2.000` and no sales or retiros **THE SYSTEM SHALL** show `Esperado $ 2.000,00`, `Contado $ 0,00` and `Diferencia -$ 2.000,00`, and after `Confirmar cierre` SHALL show the `Abrir caja` button again.

**Verify**

```bash
pnpm typecheck
pnpm lint
pnpm build
pnpm test:e2e tests/e2e/desktop.cash.spec.ts
```

**Checkpoint**

```bash
git add -- .
git commit -m "E2-T1 nonna paso 07: pantalla Caja" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-07-cash-ui
```

Rollback: `git checkout nonna-06-comanda-service -- .` desde `nonna/`. Nunca `git reset --hard`.

### `E2-T2` — Pantalla Vender

**Depends on:** E1-T6, E2-T1 · **Priority:** p0

Vender pasa a ser la pantalla inicial. Sin sesión: `Abrí la caja para vender` + botón `Ir a Caja`. Con
sesión: grilla de mosaicos (platos y bebidas activos, nombre + precio, ≥ 96 px). Tocar un plato abre el
diálogo `Guarnición` con un botón por guarnición activa (nombre + `+ $ …`) y `Sin guarnición`; tocar una
bebida la agrega directo. `CartPanel`: líneas (nombre, guarnición, cantidad con `+`/`−`, total de línea,
`Quitar`), total (`data-testid="cart-total"`), tres botones de medio (`Efectivo`, `Transferencia`,
`Tarjeta`, con `aria-pressed`), `Cobrar` deshabilitado con carrito vacío, sin medio elegido o sin
sesión. Los totales del carrito con `cart.ts` son solo para mostrar: el main recalcula. Tras
`comanda:create` exitoso: aviso `Comanda #N guardada` en `aria-live`, carrito vacío y medio sin elegir.
El e2e prepara menú y sesión con `invoke(...)`.

**Files**
- `src/renderer/src/screens/SellScreen.tsx` — nuevo
- `src/renderer/src/components/CartPanel.tsx` — nuevo
- `src/renderer/src/App.tsx` — editar: Vender como pantalla inicial; navegar a Caja desde Vender
- `tests/e2e/desktop.sell.spec.ts` — nuevo

**Acceptance**

1. **WHEN** no session is open **THE SYSTEM SHALL** show on Vender the text `Abrí la caja para vender` with a button `Ir a Caja` that opens Caja, and SHALL disable `Cobrar`.
2. **WHEN** the user taps a dish tile, picks a guarnición, repeats both taps and chooses `Efectivo` **THE SYSTEM SHALL** show a cart total equal to 2 × (dish price + guarnición price) and enable `Cobrar`.
3. **WHEN** the user presses `Cobrar` **THE SYSTEM SHALL** save the comanda, show `Comanda #1 guardada`, empty the cart, and Caja SHALL show that total under `Efectivo`.
4. **WHEN** the cart is empty or no payment method is chosen **THE SYSTEM SHALL** keep `Cobrar` disabled.
5. **WHEN** a dish is added with `Sin guarnición` **THE SYSTEM SHALL** price the line at the dish price only.

**Verify**

```bash
pnpm typecheck
pnpm lint
pnpm build
pnpm test:e2e tests/e2e/desktop.sell.spec.ts
```

**Checkpoint**

```bash
git add -- .
git commit -m "E2-T2 nonna paso 08: pantalla Vender" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-08-sell-ui
```

Rollback: `git checkout nonna-07-cash-ui -- .` desde `nonna/`.

### `E2-T3` — Historial y anulación

**Depends on:** E2-T2 · **Priority:** p0

Filtros `Desde`/`Hasta` (por defecto la fecha comercial de hoy, `businessDateOf(new Date())`), `Buscar`
(texto), medio de pago. Lista con `comanda:list` (`limit` 50, botón `Ver más` que suma `offset`), cada
fila con `#número`, hora, medio, total e insignia `Anulada`; recientes primero. Detalle en diálogo con
las líneas; botón `Anular comanda` solo si `!sessionClosed && !voidedAt`, con confirmación
(`Motivo (opcional)`, `Confirmar anulación`) que llama `comanda:void`. El e2e prepara datos con
`invoke(...)`, incluida una sesión cerrada con una comanda (abrir, vender, cerrar, abrir otra).

**Files**
- `src/renderer/src/screens/HistoryScreen.tsx` — nuevo
- `src/renderer/src/App.tsx` — editar: monta HistoryScreen
- `tests/e2e/desktop.history.spec.ts` — nuevo

**Acceptance**

1. **WHEN** two comandas exist for today **THE SYSTEM SHALL** list both on Historial, newest first, each showing number, time, payment method and total.
2. **WHEN** the user types an item name in `Buscar` **THE SYSTEM SHALL** show only comandas containing a line with that item or guarnición.
3. **WHEN** the user opens a comanda of the open session, presses `Anular comanda` and confirms **THE SYSTEM SHALL** mark it with the label `Anulada`, keep it listed, and Caja SHALL exclude its amount from the totals.
4. **WHEN** a comanda belongs to a closed session **THE SYSTEM SHALL** not show the `Anular comanda` button in its detail.

**Verify**

```bash
pnpm typecheck
pnpm lint
pnpm build
pnpm test:e2e tests/e2e/desktop.history.spec.ts
```

**Checkpoint**

```bash
git add -- .
git commit -m "E2-T3 nonna paso 09: historial y anulacion" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-09-history-ui
```

Rollback: `git checkout nonna-08-sell-ui -- .` desde `nonna/`.

### `E2-T4` — Servicio de informes

**Depends on:** E1-T6 · **Priority:** p0

`buildReport` (en `src/shared/reports.ts`, puro, sin drizzle: lo usa también la web) suma filas diarias
dentro de `rangeFor(period, key)`, agrupa ítems por (`kind`, `name`) y ordena por kind (`dish`,
`garnish`, `drink`) y luego `name.localeCompare(otro, "es")`. **Nunca ordena por cantidad** (el ranking
está fuera de alcance). `getReport(db, input)` valida `period` y `key` (`YYYY-MM-DD`, `YYYY-MM`, `YYYY`
según el período → si no, `VALIDATION`), arma las filas diarias con SQL `group by` sobre comandas **no
anuladas** del rango (por `business_date`): pagos por medio; ítems = cada línea aporta su plato/bebida
(`item_unit_cents × quantity`) y, si tiene guarnición, un ítem `garnish` (`garnish_unit_cents ×
quantity`); retiros por día; cierres = sesiones cerradas del rango; y llama `buildReport`. La prueba
crea datos con los servicios de menú, caja y comandas sobre `openDatabase(":memory:", "drizzle")`.

**Files**
- `src/shared/reports.ts` — nuevo
- `src/main/services/reports.ts` — nuevo
- `src/shared/ipc.ts` — editar: canal `report:get` (`{ period, key }` → `Report`)
- `src/main/ipc.ts` — editar: su handler
- `tests/unit/reports.test.ts` — nuevo

**Acceptance**

1. **WHEN** `getReport` runs for a day with comandas paid in each method **THE SYSTEM SHALL** return `totalCents` equal to the sum of `byPayment` totals and equal to the sum of every `items` total.
2. **WHEN** a comanda of that day is voided **THE SYSTEM SHALL** exclude its amount and its line quantities from the report.
3. **WHEN** a dish was sold 3 times with guarnición "Papas fritas" and 2 times without **THE SYSTEM SHALL** report quantity 5 for the dish and quantity 3 for "Papas fritas" as a `garnish` item.
4. **WHEN** `getReport` runs for month `2026-12` **THE SYSTEM SHALL** include every day of that month and no comanda from `2026-11-30` or `2027-01-01`.
5. **WHEN** a session opened on `2026-12-05` has a comanda created at 00:40 on `2026-12-06` **THE SYSTEM SHALL** count it in the `2026-12-05` day report.
6. **WHEN** `items` are returned **THE SYSTEM SHALL** order them by kind (`dish`, `garnish`, `drink`) and then by name, never by quantity.

**Verify**

```bash
pnpm test tests/unit/reports.test.ts
pnpm typecheck
pnpm lint
pnpm build
```

**Checkpoint**

```bash
git add -- .
git commit -m "E2-T4 nonna paso 10: servicio de informes" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-10-reports-service
```

Rollback: `git checkout nonna-09-history-ui -- .` desde `nonna/`.

### `E2-T5` — Pantalla Informes, modo oscuro y aviso de reloj

**Depends on:** E2-T3, E2-T4 · **Priority:** p1

`ReportsScreen`: pestañas `Día`, `Mes`, `Año` (≥ 48 px) con selector (fecha / mes / año, por defecto
hoy); tarjetas `Total` (`data-testid="report-total"`), `Efectivo`, `Transferencia`, `Tarjeta`,
`Retiros`; tablas `Platos`, `Guarniciones`, `Bebidas` con cantidad y total; lista de cierres (esperado,
contado, diferencia). Vacío: `Sin ventas en este período`. En `App.tsx`: botón `Modo oscuro` /
`Modo claro` (`aria-pressed`) en el encabezado que alterna la clase `dark` en `document.documentElement`
y guarda `localStorage["nonna.theme"]` (`"dark"` o `"light"`); el estado inicial se lee de la clase que
ya puso `main.tsx`. Aviso `La fecha u hora del equipo parece atrasada` (`text-warning`, `role="alert"`)
cuando `isClockBehind(new Date(), última.createdAt)` con la comanda más reciente de `comanda:list`
(`limit: 1`, `includeVoided: true`, sin filtros de fecha).

**Files**
- `src/renderer/src/screens/ReportsScreen.tsx` — nuevo
- `src/renderer/src/App.tsx` — editar: monta ReportsScreen, botón de tema, aviso de reloj
- `tests/e2e/desktop.reports.spec.ts` — nuevo
- `tests/e2e/desktop.theme.spec.ts` — nuevo

**Acceptance**

1. **WHEN** the user opens Informes after selling one dish in `Efectivo` and one drink in `Tarjeta` **THE SYSTEM SHALL** show a `Día` total equal to both sales, the per-method totals, and one row per item with its quantity.
2. **WHEN** the user switches to `Mes` and to `Año` **THE SYSTEM SHALL** show totals that include today's sales.
3. **WHEN** the selected day has no sales **THE SYSTEM SHALL** show the text `Sin ventas en este período`.
4. **WHEN** the user presses `Modo oscuro` **THE SYSTEM SHALL** add the `dark` class to `<html>`, and after a relaunch on the same data directory the class SHALL still be present.
5. **WHEN** the app starts for the first time **THE SYSTEM SHALL** render in light mode with no `dark` class on `<html>`.

**Verify**

```bash
pnpm typecheck
pnpm lint
pnpm build
pnpm test:e2e tests/e2e/desktop.reports.spec.ts
pnpm test:e2e tests/e2e/desktop.theme.spec.ts
```

**Checkpoint**

```bash
git add -- .
git commit -m "E2-T5 nonna paso 11: informes, modo oscuro y aviso de reloj" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-11-reports-ui
```

Rollback: `git checkout nonna-10-reports-service -- .` desde `nonna/`.

### `E2-T6` — Copias de seguridad diarias

**Depends on:** E2-T4 · **Priority:** p1

`backup.ts` sin `electron`: `BACKUP_RETENTION = 30`; `backupFileName(d)` → `nonna-YYYY-MM-DD.db`
(fecha local); `runDailyBackup({ sqlite, backupDir, now })` crea el archivo del día con
`await sqlite.backup(destino)` (copia en línea de better-sqlite3, consistente con WAL) solo si no
existe; `runManualBackup(...)` lo crea o reemplaza (copia a un `.tmp` en la misma carpeta y renombra);
ambas aplican la retención: listan los archivos que coinciden con `^nonna-\d{4}-\d{2}-\d{2}\.db$`,
borran los más viejos hasta dejar `BACKUP_RETENTION` y nunca tocan otros archivos;
`getBackupStatus(backupDir)` → `BackupStatus`. En `src/main/ipc.ts`: carpeta
`join(app.getPath("userData"), "backups")` (con `NONNA_DATA_DIR` queda adentro); `registerIpc` corre
`runDailyBackup` al iniciar sin bloquear la ventana (`void …catch(console.error)`) y después de cada
`session:close` exitoso; `backup:openFolder` usa `shell.openPath`. La prueba usa una base en archivo
temporal (`mkdtempSync`) y fechas fijas.

**Files**
- `src/main/services/backup.ts` — nuevo
- `src/shared/ipc.ts` — editar: `BackupStatus` y canales `backup:status`, `backup:run`, `backup:openFolder`
- `src/main/ipc.ts` — editar: handlers y copia diaria
- `tests/unit/backup.test.ts` — nuevo

**Acceptance**

1. **WHEN** `runDailyBackup` runs twice on the same local day **THE SYSTEM SHALL** leave exactly one file named `nonna-YYYY-MM-DD.db` for that day in the backup directory.
2. **WHEN** the backup file is opened with `better-sqlite3` **THE SYSTEM SHALL** contain the rows present in the source database at backup time.
3. **WHEN** more than `BACKUP_RETENTION` backup files exist **THE SYSTEM SHALL** delete the oldest ones until exactly `BACKUP_RETENTION` remain, and SHALL never delete files that do not match `nonna-YYYY-MM-DD.db`.
4. **WHEN** `runManualBackup` runs on a day that already has a backup **THE SYSTEM SHALL** overwrite that day's file with the current data.

**Verify**

```bash
pnpm test tests/unit/backup.test.ts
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
git commit -m "E2-T6 nonna paso 12: copias de seguridad diarias" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-12-backup
```

Rollback: `git checkout nonna-11-reports-ui -- .` desde `nonna/`.

---

## Aceptación de la épica

La épica está hecha cuando todas sus tareas están `done` **y**:

1. **WHEN** the desktop e2e suite runs on a fresh build **THE SYSTEM SHALL** pass the cash, sell, history, reports and theme specs with 0 failed, proving a full day (open, sell, retiro, void, report, close) works offline.
2. **WHEN** `pnpm test` runs **THE SYSTEM SHALL** exit 0 with the reports and backup suites passing alongside every suite from epic 01.

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm build && pnpm test:e2e
```

Desde la raíz del proyecto. Ningún criterio depende de red ni de una persona.

## Trampas

- **Ordenar ítems por cantidad** — eso es un ranking de más vendidos, fuera de alcance. Orden fijo: kind y nombre.
- **Recalcular totales en el renderer y mandarlos** — el main ignora precios del renderer; la pantalla solo muestra.
- **Fechas con `toLocaleDateString`** — la salida cambia según el runtime y rompe las aserciones; usar `dates.ts`.
- **Anular desde una sesión cerrada en la UI** — el botón no debe existir; el servicio igual responde `SESSION_CLOSED`.
- **Copiar `nonna.db` con `fs.copyFile`** — con WAL abierto la copia puede quedar inconsistente; usar `sqlite.backup()`.
- **Retención que borra cualquier `.db`** — el patrón es exacto; un archivo del usuario en la carpeta no se toca.
- **E2E sin `pnpm build` previo** — prueban `out/` viejo.

## Antes de seguir

- [ ] Todas las tareas de esta épica están `done` en `tasks.json` — ninguna `in_progress`.
- [ ] Pasaron todos los comandos `verify` de cada tarea, no solo el primero.
- [ ] No se editó ningún comando `verify` ni se salteó uno porque faltara un archivo.
- [ ] **Cada tarea tiene su tag** — `git tag -l 'nonna-*'` lista `nonna-07-cash-ui` … `nonna-12-backup`.
- [ ] El gate pasa limpio desde la raíz del proyecto.
- [ ] Cada contrato "Producido" existe con la firma indicada.
- [ ] No se modificó ningún archivo fuera del subárbol.
- [ ] `.env.example` no cambia: esta épica no agrega variables.
- [ ] Un commit por tarea, con el id de la tarea al principio del mensaje, seguido de su tag.
