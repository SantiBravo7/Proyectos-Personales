# Nonna — Blueprint

> Generado por The Architect el 2026-12-05
> Forma: desktop-app (secundaria: tablero web estático) · `knowledge/shapes/desktop-app.md`
> Runtime track: ts-node · `knowledge/runtime-tracks/ts-node.md`
> Modo de emisión: bundle (18 pasos)
> Versión del blueprint: 1
> Versiones verificadas: 2026-12-05 — ver §11 para la procedencia de cada paquete

**Dónde vive esto.** La raíz del proyecto es `.../Proyectos-personales/nonna/` y este bundle está en
`nonna/blueprints/nonna/`. Todo comando de este documento corre **desde `nonna/`**, en Git Bash. El
primer paso del constructor es el bloque *Bootstrap* de §10, que copia `blueprints/nonna/workspace/`
(una sola carpeta) a la raíz del proyecto.

**Dónde está el código literal.** Los cuerpos completos de los archivos de los pasos 1, 2 y 13 están
en la tarea correspondiente de `blueprints/nonna/epics/` (E1-T1, E1-T2, E3-T1): el epic es la unidad que
el constructor ejecuta y debe ser autosuficiente. Este documento da el porqué y el contrato.

---

## 1. Visión general y fuera de alcance

### Visión
Nonna es el sistema de mostrador de **una** rotisería (cliente del usuario). Corre en la PC Windows del
local, sin contraseña y sin internet: el dueño carga su menú (platos, guarniciones con precio propio que
se suma al plato, bebidas), toma cada pedido como una **comanda** con un único medio de pago (efectivo,
transferencia o tarjeta), abre y cierra la caja con fondo inicial, registra **retiros** de efectivo con
motivo, y ve informes por día, mes y año con la cantidad vendida de cada plato, guarnición y bebida. Los
precios viejos nunca alteran ventas pasadas.

Cuando la PC tiene internet, cada cambio viaja en una sola dirección a un Postgres gratuito (Supabase), y
el dueño ve desde su casa, en el celular, un tablero de solo lectura con totales, medios de pago,
retiros, cierres de caja y comandas, entrando con Google. Todo es gratuito: la app local es la verdad y
la nube es un espejo que puede estar pausado o desactualizado sin que el local deje de vender.

### Usuarios
| Persona | Qué viene a hacer | Frecuencia |
|---|---|---|
| Dueño / cajero en el mostrador | Tomar comandas, cobrar, abrir/cerrar caja, registrar retiros | Diaria, decenas a cientos de veces |
| Dueño administrando | Editar el menú y precios, revisar historial, anular, mirar informes | Semanal |
| Dueño desde casa | Mirar ventas, cierres y retiros en el celular | Diaria |
| Instalador (el usuario, técnico) | Instalar, configurar la cuenta técnica de nube, reinstalar versiones | Una vez y en cada versión |

### Objetivos — alcance v1
1. Menú administrable: platos, guarniciones y bebidas con precio; desactivar en lugar de borrar.
2. Comanda por venta con líneas (cantidad, precio, total), fecha/hora del equipo y un solo medio de pago; historial buscable; anulación que conserva la comanda.
3. Caja: apertura con fondo (puede ser 0), totales por medio de pago, retiros con motivo, cierre con esperado, contado y diferencia.
4. Informes por día, mes y año: totales, medios de pago y cantidad de cada ítem.
5. Modo oscuro opcional (claro por defecto), botones grandes, pocos clics.
6. Sincronización unidireccional PC → nube con cola, reintentos e indicador de última sincronización; copia de seguridad local diaria con retención.
7. Tablero web de solo lectura con acceso Google restringido al email del dueño (hook + RLS), usable en el celular.

### Fuera de alcance — v1

| No se construye | Por qué no ahora | Revisar cuando |
|---|---|---|
| Impresión de comandas o tickets | El local no imprime hoy; agrega drivers y una superficie de fallas | El dueño compre una impresora térmica y lo pida |
| Facturación fiscal AFIP/ARCA | Requiere certificado, homologación y responsabilidad legal | El local necesite facturar electrónicamente desde el mostrador |
| Stock / inventario | No se pidió; duplica el modelo de datos | El dueño quiera saber faltantes por sistema |
| Múltiples usuarios / roles / contraseña en escritorio | Un solo usuario en una sola PC | Haya empleados con turnos |
| Ranking de más vendidos | Pedido explícito de no hacerlo; los informes ordenan por tipo y nombre | El dueño lo pida explícitamente |
| Cargar o editar ventas desde la web | La web es de solo lectura; dos escritores rompen la sincronización unidireccional | Haya una segunda caja |
| Actualización automática | Se reinstala a mano; evita servidor de actualizaciones y firma | Haya más de un local o versiones frecuentes |
| Firma de código | Un certificado cuesta dinero; se acepta el aviso de SmartScreen | El cliente no tolere el aviso |
| Pagos mixtos (parte efectivo, parte tarjeta) | Un medio por comanda mantiene caja e informes simples | Sea frecuente en el mostrador |

**El constructor no implementa nada de esta tabla**, aunque parezca un agregado chico en un paso vecino.
Si un paso parece requerir algo de acá, es un defecto del blueprint: parar y reportarlo.

### Métricas de éxito
| Métrica | Objetivo | Cómo se mide |
|---|---|---|
| Clics para una venta de 1 plato con guarnición en efectivo | ≤ 4 (plato, guarnición, Efectivo, Cobrar) | `tests/e2e/desktop.sell.spec.ts` recorre exactamente ese flujo |
| Ventas perdidas por falta de internet | 0 | Pruebas de sincronización con servidor caído (`tests/unit/sync.test.ts`, `desktop.settings.spec.ts`) |
| Retraso de la web con internet en el local | < 5 min | Indicador `Última sincronización` del tablero, revisado la primera semana |
| Diferencias de caja explicadas | 100 % de los cierres muestran esperado, contado y diferencia | Pantalla Caja y lista de cierres del tablero |

---

## 2. Stack técnico

**Runtime track: ts-node.** Esta tabla nombra elecciones, no versiones: toda versión vive en §11.

Las versiones vienen del informe de `stack-researcher` de esta sesión (verificado 2026-12-05). El
archivo del track es respaldo y no se usó para ningún pin.

| Capa | Elección | Por qué esto y no lo otro |
|---|---|---|
| Lenguaje / runtime | TypeScript sobre Node 24 (el que trae Electron) | Un solo lenguaje para escritorio, web, pruebas y scripts; Go/Python no aportan nada a una UI |
| Shell de escritorio | Electron | Trae su propio Chromium: un solo motor, `better-sqlite3` probado, Playwright puede manejarlo. Tauri (WebView2 + Rust) da instaladores chicos pero suma Rust y un toolchain nativo a un proyecto de una persona |
| Build de escritorio | electron-vite (Vite) | Compila main, preload y renderer con una config; Forge agrega más piezas de las que se usan |
| Framework UI | React | Ecosistema y Playwright; no hace falta SSR (todo es local) |
| Estilos | Tailwind CSS 4 con tokens CSS | Tokens en un archivo, modo oscuro por clase; CSS-in-JS choca con Tailwind (stack-compatibility) |
| Componentes | Propios, sin librería | Pocas pantallas, botones grandes; shadcn/Radix agregan peso y estética de escritorio fino que no sirve en un mostrador |
| Base local | SQLite vía better-sqlite3 | Archivo único, transacciones síncronas, sin servicio que arrancar; IndexedDB no sirve para copias de seguridad ni para leer desde main |
| Acceso a datos | Drizzle ORM + drizzle-kit | Esquema tipado como única fuente y migraciones generadas; Prisma suma un motor binario |
| Validación | zod | Entrada de IPC es `unknown`; un esquema por canal |
| Base en la nube | Supabase Postgres (plan gratuito) | Postgres + Auth Google + RLS sin servidor propio, gratis. Firebase no tiene SQL ni RLS por filas |
| Auth web | Supabase Auth con Google + hook *Before User Created* + RLS | Una sola fuente de sesión; el hook impide que exista cualquier cuenta ajena |
| Auth escritorio → nube | Cuenta técnica email/contraseña de Supabase, contraseña cifrada con `safeStorage` | Nunca se embarca `service_role`; RLS distingue `device` de `owner` |
| Trabajo en segundo plano | Bucle en el proceso main (cada 60 s + tras cada cambio) | Un solo proceso, una sola PC; no hace falta cola externa |
| Sincronización | Outbox local + upsert REST idempotente por UUID | Sin dependencias: `fetch` contra PostgREST y GoTrue; probable 100 % offline con un servidor falso |
| Pagos | NOT APPLICABLE — no se cobra en línea; el medio de pago es solo un dato de la comanda | — |
| Almacenamiento de archivos | NOT APPLICABLE — no hay archivos subidos; las copias de seguridad son locales | — |
| Email / notificaciones | NOT APPLICABLE — v1 no notifica; el dueño mira el tablero | — |
| Hosting web | Cloudflare Workers con *static assets* (`not_found_handling: "single-page-application"`) | Gratis, sin servidor; Pages fue reemplazado por Workers static assets |
| Empaquetado | electron-builder, NSIS por usuario, sin firma | Instalador de un clic sin admin; MSI requiere más configuración |
| Pruebas | Vitest (unitarias) + Playwright (Electron y web) | Corren sin red ni cuentas |
| Lint / formato | Biome | Una herramienta; reemplaza ESLint + Prettier |
| Gestor de paquetes | pnpm (versión por `packageManager`) | Lo fija el track; corepack no está instalado y no se usa |

### Verificación de compatibilidad
Revisado contra `knowledge/stack-compatibility.md`. Una combinación conocida aplica y está resuelta:
**Biome + Tailwind v4** (`@theme`, `@custom-variant`, `@source`) — `biome.json` emitido en §19.6 lleva
`css.parser.tailwindDirectives: true` desde el bootstrap. No hay dos proveedores de identidad (solo
Supabase Auth), ni CSS-in-JS, ni procesos de larga vida en un host serverless (el bucle de sync vive en
la PC; la web es estática). Ninguna otra combinación conocida como mala.

---

## 3. Estructura de directorios

```
nonna/                                   # raíz del proyecto (dentro de un repo git padre)
  .workspace-applied                     # marcador: el workspace ya se copió (Bootstrap) — commiteado
  .gitignore  .gitattributes  .nvmrc     # §19.6 · LF forzado · Node 24
  .env.example                           # §19.6 — claves vacías, commiteado
  package.json  pnpm-workspace.yaml      # §19.6 — manifiesto y ajustes de pnpm (allowBuilds)
  pnpm-lock.yaml                         # generado por `pnpm install` en Bootstrap — commiteado
  biome.json  tsconfig.json              # §19.6
  electron.vite.config.ts                # §19.6 — salidas out/main, out/preload, out/renderer
  vite.web.config.ts                     # §19.6 — tablero web → dist-web/ (mock → .tmp/web-mock/)
  vitest.config.ts                       # §19.6
  playwright.config.ts                   # §19.6 — e2e de escritorio (desktop.*.spec.ts)
  playwright.web.config.ts               # §19.6 — e2e web (web.*.spec.ts), servidor mock :4173
  drizzle.config.ts                      # §19.6 — sqlite, esquema → drizzle/
  electron-builder.yml                   # §19.6 — NSIS x64, release/
  wrangler.jsonc                         # §19.6 — Workers static assets, dist-web/
  CLAUDE.md  AGENTS.md                   # §19.1 · §19.2
  .claude/
    settings.json                        # §19.3
    rules/data-and-sync.md  rules/ui.md  rules/tests.md   # §19.5
    skills/add-ipc-channel/SKILL.md  skills/change-local-schema/SKILL.md   # §19.4
  blueprints/nonna/                      # este bundle (documentación; excluido de toda herramienta)
  drizzle/                               # migraciones SQLite generadas por `pnpm db:generate` (paso 2) — no se editan
  supabase/
    migrations/0001_nonna_init.sql       # paso 13 — esquema nube, RLS, vistas, hook (escrito a mano)
  docs/
    instalacion.md                       # paso 18 — guía para el dueño/instalador
    puesta-en-marcha.md                  # paso 18 — checklist de lanzamiento (copia operativa de §20.1)
  src/
    shared/                              # código puro usado por main, renderer y web
      ipc.ts                             # paso 1 (crece en 3,5,6,10,12,15) — contrato IPC, Result, constantes de dominio
      money.ts                           # paso 4 — formatCents, parsePesos
      dates.ts                           # paso 5 — businessDateOf, rangos, isClockBehind, formato de fecha
      cart.ts                            # paso 6 — precio de líneas y totales
      reports.ts                         # paso 10 — buildReport y tipos de filas diarias
      cloud.ts                           # paso 13 — CLOUD_TABLES y toCloudRow
    main/                                # proceso principal de Electron
      index.ts                           # paso 1 (2,3) — ventana, rutas, modo --smoke
      ipc.ts                             # paso 3 (5,6,10,12,15) — mapa IpcHandlers, bucle de sync, safeStorage
      db/schema.ts                       # paso 2 — esquema Drizzle (única fuente)
      db/client.ts                       # paso 2 — openDatabase(archivo, carpetaMigraciones)
      services/menu.ts                   # paso 3
      services/cash.ts                   # paso 5 (14)
      services/comandas.ts               # paso 6 (14)
      services/reports.ts                # paso 10
      services/backup.ts                 # paso 12
      services/sync.ts                   # paso 14 — outbox, transporte REST, flushOnce
    preload/index.ts                     # paso 1 — contextBridge (sandbox, CJS)
    renderer/
      index.html                         # §19.6
      src/main.tsx                       # §19.6 — monta <App/>, aplica tema guardado
      src/theme.css  src/styles.css      # §19.6 — tokens (§7) y entrada de Tailwind
      src/App.tsx                        # paso 1 (4,7,8,9,11,15) — navegación y encabezado
      src/screens/MenuScreen.tsx         # paso 4
      src/screens/CashScreen.tsx         # paso 7
      src/screens/SellScreen.tsx         # paso 8
      src/components/CartPanel.tsx       # paso 8
      src/screens/HistoryScreen.tsx      # paso 9
      src/screens/ReportsScreen.tsx      # paso 11
      src/screens/SettingsScreen.tsx     # paso 15
  web/
    index.html  src/styles.css           # §19.6
    src/env.d.ts                         # paso 16 — declara __NONNA_MOCK__
    src/data.ts  src/auth.ts  src/mock.ts   # paso 16
    src/main.tsx  src/App.tsx            # paso 17
  tests/
    setup.ts                             # §19.6 — TZ fija
    unit/ipc-contract.test.ts            # paso 1
    unit/db.test.ts                      # paso 2
    unit/menu.test.ts                    # paso 3
    unit/money.test.ts                   # paso 4
    unit/cash.test.ts                    # paso 5
    unit/comandas.test.ts                # paso 6
    unit/reports.test.ts                 # paso 10
    unit/backup.test.ts                  # paso 12
    unit/cloud-sql.test.ts               # paso 13
    unit/sync.test.ts                    # paso 14
    unit/web-data.test.ts                # paso 16
    helpers/fake-supabase.ts             # paso 14 — servidor node:http que imita GoTrue + PostgREST
    e2e/fixtures.ts                      # §19.6 — lanzar Electron con carpeta de datos temporal
    e2e/desktop.menu.spec.ts             # paso 4
    e2e/desktop.cash.spec.ts             # paso 7
    e2e/desktop.sell.spec.ts             # paso 8
    e2e/desktop.history.spec.ts          # paso 9
    e2e/desktop.reports.spec.ts  e2e/desktop.theme.spec.ts   # paso 11
    e2e/desktop.settings.spec.ts         # paso 15
    e2e/web.dashboard.spec.ts            # paso 17
  # generados, ignorados por git: node_modules/ out/ release/ dist-web/ .tmp/
```

**Reglas de frontera**
- `src/main/services/**` nunca importa `electron`; recibe `db` y `now`. Solo `src/main/index.ts` y `src/main/ipc.ts` importan `electron`.
- `src/main/db/client.ts` es el único lugar que abre SQLite.
- `src/shared/**` es puro: sin `electron`, sin `node:*`, sin drizzle. Lo importan main, renderer, web y pruebas.
- El renderer solo habla con main por `window.nonna.invoke`; el preload solo reenvía canales de `IPC_CHANNELS`.
- `web/src/**` solo importa `src/shared/**` y `src/renderer/src/theme.css` de fuera de `web/`.
- **Convención de imports:** especificadores relativos con extensión `.ts`/`.tsx`, sin alias. Está reconciliada con cada cargador en la *matriz de convención de resolución* de §19.6.

Las rutas de salida de este árbol (`out/main/index.js`, `out/preload/index.cjs`, `release/...`,
`dist-web/`) salen de la tabla *Reconciliación de valores entre artefactos* de §19.6.

---

## 4. Modelo de datos

### Entidades locales (SQLite)

Dinero en centavos enteros (`INTEGER`). Fechas/hora en texto ISO 8601 UTC. `business_date` en texto
`YYYY-MM-DD`: es la fecha local del equipo **en que se abrió la sesión de caja** (ver reglas de caja).

**menu_items** — platos, guarniciones y bebidas. Nunca se borran; se desactivan.

| Campo | Tipo | Restricciones | Notas |
|---|---|---|---|
| id | text | PK | UUID generado en la PC |
| kind | text | not null, `dish`/`garnish`/`drink` | tipo de ítem |
| name | text | not null | como se muestra |
| name_key | text | not null, único junto con `kind` | `lower(trim(name))`, evita duplicados |
| price_cents | integer | not null, ≥ 0 | precio vigente; la guarnición se suma al plato |
| active | integer (bool) | not null, default 1 | 0 = oculto al vender |
| sort_order | integer | not null, default 0 | orden en la grilla |
| created_at, updated_at | text | not null | ISO UTC |

**cash_sessions** — una apertura/cierre de caja. Una sola abierta a la vez.

| Campo | Tipo | Restricciones | Notas |
|---|---|---|---|
| id | text | PK | UUID |
| business_date | text | not null, indexado | fecha local de apertura |
| opened_at | text | not null | ISO UTC |
| opening_cents | integer | not null, ≥ 0 | fondo inicial |
| closed_at | text | null = abierta | ISO UTC |
| cash_sales_cents, retiros_cents, expected_cents, counted_cents, difference_cents | integer | null hasta el cierre | foto inmutable del cierre |
| updated_at | text | not null | |

**comandas** — una venta. Nunca se borra; se anula.

| Campo | Tipo | Restricciones | Notas |
|---|---|---|---|
| id | text | PK | UUID |
| session_id | text | FK → cash_sessions, restrict | sesión abierta al vender |
| number | integer | not null, único por sesión | correlativo desde 1 por sesión ("Comanda #12") |
| business_date | text | not null, indexado | copia de la sesión |
| created_at | text | not null, indexado | hora del equipo (UTC) |
| payment_method | text | `efectivo`/`transferencia`/`tarjeta` | uno solo |
| total_cents | integer | not null, ≥ 0 | suma de líneas |
| voided_at | text | null | anulada si no es null |
| void_reason | text | null | texto libre opcional |
| updated_at | text | not null | |

**comanda_lines** — renglones con foto de nombre y precio.

| Campo | Tipo | Restricciones | Notas |
|---|---|---|---|
| id | text | PK | UUID |
| comanda_id | text | FK → comandas, restrict, indexado | |
| position | integer | not null | orden en la comanda |
| item_id | text | FK → menu_items, restrict | |
| item_kind | text | `dish`/`drink` | una guarnición nunca es ítem principal |
| item_name | text | not null | foto del nombre |
| item_unit_cents | integer | not null | foto del precio del plato/bebida |
| garnish_id | text | FK → menu_items, null | solo en platos |
| garnish_name | text | null | foto |
| garnish_unit_cents | integer | not null, default 0 | foto |
| quantity | integer | 1..99 | |
| line_total_cents | integer | = (item_unit + garnish_unit) × quantity | |

**retiros** — salida de efectivo de la caja abierta.

| Campo | Tipo | Restricciones | Notas |
|---|---|---|---|
| id | text | PK | UUID |
| session_id | text | FK → cash_sessions, restrict | |
| business_date | text | not null | copia de la sesión |
| created_at | text | not null | ISO UTC |
| amount_cents | integer | > 0 | siempre efectivo |
| reason | text | not null, 1..200 | "Compra de pan" |
| updated_at | text | not null | |

**settings** — clave/valor (`key` text PK, `value` text). Claves: `device.id`, `cloud.url`,
`cloud.anonKey`, `cloud.email`, `cloud.passwordEnc` (base64 de los bytes cifrados por `safeStorage`),
`sync.lastSuccessAt`, `sync.lastError`.

**outbox** — cambios pendientes de subir.

| Campo | Tipo | Restricciones | Notas |
|---|---|---|---|
| id | integer | PK autoincrement | orden de llegada |
| entity | text | `cash_sessions`/`comandas`/`comanda_lines`/`retiros` | tabla destino |
| entity_id | text | not null | UUID de la fila |
| payload | text | not null | JSON de la fila ya mapeada a la nube |
| created_at | text | not null | |
| attempts | integer | not null, default 0 | |
| last_error | text | null | |
| next_attempt_at | text | null, indexado | backoff |

Además drizzle crea su tabla de control `__drizzle_migrations`.

### Reglas de caja (decisiones)
1. **Vender exige caja abierta.** Sin sesión abierta, `Cobrar` está deshabilitado y el servicio responde `NO_OPEN_SESSION`.
2. **Una sola sesión abierta.** Abrir con otra abierta → `SESSION_ALREADY_OPEN`.
3. **Sesión que cruza la medianoche:** todo lo que ocurre en la sesión (comandas, retiros, cierre) cuenta en el `business_date` de la apertura. Una comanda de las 00:40 de una sesión abierta a las 19:00 del día 5 suma al día 5. Así cierre e informe diario siempre coinciden.
4. **Anular solo en la sesión abierta.** Una comanda de una sesión cerrada no se puede anular (`SESSION_CLOSED`): el cierre es una foto que nada modifica. La anulación conserva la comanda, la marca y la excluye de totales.
5. **Retiros:** monto > 0, motivo obligatorio (1–200 caracteres), siempre de efectivo, y nunca mayor que el efectivo esperado en ese momento (`INSUFFICIENT_CASH`).
6. **Esperado = fondo + ventas en efectivo no anuladas − retiros.** Diferencia = contado − esperado (negativa = falta plata).
7. **Precios:** el main lee el precio vigente al crear la comanda y lo copia en la línea; cambiar precios después no toca líneas existentes.
8. **Reloj del equipo:** se usa tal cual; si la hora actual es más de 5 minutos anterior a la última comanda registrada, la app muestra un aviso (`isClockBehind`).

### Relaciones
- `cash_sessions` —(1:N)→ `comandas` · borrar: RESTRICT (nunca se borra nada).
- `cash_sessions` —(1:N)→ `retiros` · RESTRICT.
- `comandas` —(1:N)→ `comanda_lines` · RESTRICT.
- `menu_items` —(1:N)→ `comanda_lines.item_id` y `.garnish_id` · RESTRICT (los ítems se desactivan).

### Índices
| Tabla | Índice | Por qué |
|---|---|---|
| menu_items | único (kind, name_key) | sin nombres duplicados por tipo |
| cash_sessions | business_date · closed_at | informes por fecha · buscar la sesión abierta |
| comandas | único (session_id, number) · business_date · created_at | numeración · informes · historial ordenado |
| comanda_lines | comanda_id | detalle de comanda |
| retiros | session_id | totales de caja |
| outbox | next_attempt_at | elegir pendientes vencidos |

### Esquema
El esquema Drizzle completo y literal (`src/main/db/schema.ts`) y `src/main/db/client.ts` están en
`epics/01-base-y-ventas.md`, tarea E1-T2. Las tablas, columnas y restricciones son exactamente las de
las tablas de arriba.

### Esquema en la nube (Supabase)
Tablas `cash_sessions`, `comandas`, `comanda_lines`, `retiros` con **los mismos nombres de columna**
que SQLite (tipos Postgres: `uuid`, `date`, `timestamptz`, `bigint`) más `synced_at timestamptz default
now()`; `device_status (device_id, last_sync_at, app_version, pending_count)`;
`allowed_identities (email, role in ('owner','device'))` sin políticas (ilegible por API); función
`nonna_role()`; vistas `report_daily_payments`, `report_daily_items`, `report_daily_retiros` con
`security_invoker = true`; hook `hook_before_user_created`. RLS: `owner` y `device` pueden leer, solo
`device` inserta/actualiza, nadie borra, `anon` no tiene nada. SQL literal completo:
`epics/03-nube-y-entrega.md`, tarea E3-T1 (archivo `supabase/migrations/0001_nonna_init.sql`).

### Migraciones
- **Local:** drizzle-kit (`pnpm db:generate`) escribe las migraciones en `drizzle/` con el nombre que elige; la app las aplica al iniciar con `migrate()` (`openDatabase`). Solo hacia adelante; columnas nuevas con default o nullable, porque la PC del cliente abre bases de versiones anteriores. En la app empaquetada la carpeta se copia a `resources/drizzle` (`extraResources`).
- **Nube:** archivos SQL numerados en `supabase/migrations/`, aplicados a mano en el SQL Editor (checklist §20.1). Nunca se edita uno ya aplicado; se agrega `0002_…`.

### Datos semilla
Ninguno: el primer arranque abre con menú vacío y la pantalla Menú muestra "Todavía no cargaste
productos". Las pruebas crean sus datos (`invoke` en e2e, servicios en unitarias).

---

## 5. Diseño de API

La "API" de la app de escritorio es IPC entre renderer y main. La nube no expone API propia: la PC usa
la REST de Supabase (GoTrue + PostgREST) y la web usa `@supabase/supabase-js`.

### Convenciones
- Base: canales IPC `dominio:acción`, invocados con `window.nonna.invoke(canal, entrada)` (`ipcRenderer.invoke` / `ipcMain.handle`).
- Sobre de respuesta, sin excepciones: `{ ok: true, data: T }` o `{ ok: false, error: { code: ErrorCode, message: string } }`. `message` en castellano, apto para mostrar.
- Códigos de error: `VALIDATION`, `NOT_FOUND`, `NO_OPEN_SESSION`, `SESSION_ALREADY_OPEN`, `SESSION_CLOSED`, `INSUFFICIENT_CASH`, `ALREADY_VOIDED`, `DUPLICATE_NAME`, `INACTIVE_ITEM`, `SECURE_STORAGE_UNAVAILABLE`, `INTERNAL`. Un handler que lanza se convierte en `INTERNAL` en `src/main/ipc.ts` (con `console.error`).
- Validación: zod dentro de cada servicio de `src/main/services/`; la entrada llega como `unknown`.
- Paginación: `comanda:list` con `limit` (1–200, por defecto 50) y `offset`.
- Idempotencia: no aplica dentro de la PC (un solo proceso, transacciones síncronas). Hacia la nube, cada fila se sube con upsert por `id` UUID (`on_conflict=id`), así repetir un envío no duplica.
- Límites de tasa: NOT APPLICABLE dentro de la PC (un solo usuario local); el bucle de sync espacia los reintentos con `backoffMs`.

### Contrato (se agrega a `src/shared/ipc.ts` paso a paso)

```ts
export const PAYMENT_METHODS = ["efectivo", "transferencia", "tarjeta"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const MENU_KINDS = ["dish", "garnish", "drink"] as const;
export type MenuKind = (typeof MENU_KINDS)[number];

export type MenuItem = { id: string; kind: MenuKind; name: string; priceCents: number; active: boolean; sortOrder: number; createdAt: string; updatedAt: string };
export type CashSession = { id: string; businessDate: string; openedAt: string; openingCents: number; closedAt: string | null; cashSalesCents: number | null; retirosCents: number | null; expectedCents: number | null; countedCents: number | null; differenceCents: number | null };
export type SessionSummary = { session: CashSession; byPayment: Record<PaymentMethod, number>; retirosCents: number; expectedCashCents: number; comandasCount: number };
export type Retiro = { id: string; sessionId: string; businessDate: string; createdAt: string; amountCents: number; reason: string };
export type ComandaLine = { id: string; position: number; itemId: string; itemKind: "dish" | "drink"; itemName: string; itemUnitCents: number; garnishId: string | null; garnishName: string | null; garnishUnitCents: number; quantity: number; lineTotalCents: number };
export type Comanda = { id: string; sessionId: string; number: number; businessDate: string; createdAt: string; paymentMethod: PaymentMethod; totalCents: number; voidedAt: string | null; voidReason: string | null; sessionClosed: boolean; lines: ComandaLine[] };
export type ComandaQuery = { fromDate: string | null; toDate: string | null; query: string; paymentMethod: PaymentMethod | null; includeVoided: boolean; limit: number; offset: number };
export type BackupStatus = { dir: string; latestFile: string | null; latestAt: string | null; count: number };
export type CloudConfigInput = { url: string; anonKey: string; email: string; password: string };
export type CloudConfigView = { configured: boolean; url: string; email: string };
export type SyncStatus = { configured: boolean; online: boolean; pendingCount: number; lastSuccessAt: string | null; lastError: string | null; nextAttemptAt: string | null };
// Report y ReportPeriod viven en src/shared/reports.ts (paso 10).
```

### Canales

| Canal | Entrada | Salida | Paso | Errores |
|---|---|---|---|---|
| `app:version` | `null` | `{ version }` | 1 | — |
| `menu:list` | `{ includeInactive }` | `MenuItem[]` (orden: kind, sort_order, name) | 3 | — |
| `menu:create` | `{ kind, name, priceCents }` | `MenuItem` | 3 | VALIDATION, DUPLICATE_NAME |
| `menu:update` | `{ id, name, priceCents, sortOrder }` | `MenuItem` | 3 | VALIDATION, NOT_FOUND, DUPLICATE_NAME |
| `menu:setActive` | `{ id, active }` | `MenuItem` | 3 | NOT_FOUND |
| `session:current` | `null` | `SessionSummary \| null` | 5 | — |
| `session:open` | `{ openingCents }` | `SessionSummary` | 5 | VALIDATION, SESSION_ALREADY_OPEN |
| `session:close` | `{ countedCents }` | `CashSession` | 5 | VALIDATION, NO_OPEN_SESSION |
| `session:list` | `{ limit }` | `CashSession[]` (recientes primero) | 5 | — |
| `retiro:create` | `{ amountCents, reason }` | `Retiro` | 5 | VALIDATION, NO_OPEN_SESSION, INSUFFICIENT_CASH |
| `retiro:list` | `{ sessionId }` | `Retiro[]` | 5 | — |
| `comanda:create` | `{ paymentMethod, lines: { itemId, garnishId, quantity }[] }` | `Comanda` | 6 | VALIDATION, NO_OPEN_SESSION, NOT_FOUND, INACTIVE_ITEM |
| `comanda:list` | `ComandaQuery` | `{ items: Comanda[]; total }` | 6 | VALIDATION |
| `comanda:get` | `{ id }` | `Comanda` | 6 | NOT_FOUND |
| `comanda:void` | `{ id, reason }` | `Comanda` | 6 | NOT_FOUND, ALREADY_VOIDED, SESSION_CLOSED |
| `report:get` | `{ period: "day"\|"month"\|"year", key }` | `Report` | 10 | VALIDATION |
| `backup:status` | `null` | `BackupStatus` | 12 | — |
| `backup:run` | `null` | `BackupStatus` | 12 | INTERNAL |
| `backup:openFolder` | `null` | `{ opened }` | 12 | — |
| `cloud:getConfig` | `null` | `CloudConfigView` | 15 | — |
| `cloud:setConfig` | `CloudConfigInput` | `CloudConfigView` | 15 | VALIDATION, SECURE_STORAGE_UNAVAILABLE |
| `sync:status` | `null` | `SyncStatus` | 15 | — |
| `sync:run` | `null` | `SyncStatus` | 15 | — |

### Endpoints críticos — detalle

**`comanda:create`** (servicio `createComanda(db, input, now)`)
- Entrada: `paymentMethod` ∈ `PAYMENT_METHODS`; `lines` 1..50; cada línea `itemId` (uuid), `garnishId` (uuid o `null`), `quantity` entero 1..99.
- Reglas: sesión abierta (si no, `NO_OPEN_SESSION`); cada `itemId` existe (`NOT_FOUND`), está activo (`INACTIVE_ITEM`) y es `dish` o `drink` (si es `garnish`, `VALIDATION`); `garnishId` solo con `dish`, debe ser `garnish` activo; precios leídos de `menu_items` en esa transacción.
- Efectos: en una transacción inserta la comanda (`number` = máximo de la sesión + 1, `business_date` = de la sesión, `created_at` = `now`) y sus líneas con foto de nombre y precio; desde el paso 14 encola `comandas` y `comanda_lines` en `outbox`.
- Salida: `Comanda` con `lines` en orden de `position`.

**`comanda:void`** (`voidComanda(db, input, now)`)
- Entrada: `id` uuid, `reason` string ≤ 200 o `null`.
- Errores: `NOT_FOUND`; `ALREADY_VOIDED` si `voided_at` no es null; `SESSION_CLOSED` si su sesión está cerrada.
- Efecto: `voided_at = now`, `void_reason`, `updated_at`; desde el paso 14 encola `comandas`.

**`session:close`** (`closeSession(db, input, now)`)
- Entrada: `countedCents` entero ≥ 0.
- Calcula `cash_sales_cents` (efectivo no anulado), `retiros_cents`, `expected_cents` = fondo + efectivo − retiros, `difference_cents` = contado − esperado; guarda `closed_at`. Desde el paso 12 dispara la copia de seguridad diaria; desde el 14 encola `cash_sessions`.

**`retiro:create`** (`createRetiro(db, input, now)`)
- Entrada: `amountCents` entero > 0; `reason` recortado 1..200.
- Errores: `NO_OPEN_SESSION`; `INSUFFICIENT_CASH` si supera el esperado actual; `VALIDATION`.

**Sincronización (salida hacia Supabase, `src/main/services/sync.ts`)**
- Token: `POST {url}/auth/v1/token?grant_type=password`, cabeceras `apikey: {anonKey}`, `Content-Type: application/json`, cuerpo `{ "email", "password" }` → `{ access_token, expires_in, ... }`; se reutiliza hasta 60 s antes de vencer.
- Subida: `POST {url}/rest/v1/{tabla}?on_conflict={clave}` con `apikey`, `Authorization: Bearer {access_token}`, `Content-Type: application/json`, `Prefer: resolution=merge-duplicates,return=minimal`, cuerpo = arreglo de filas (`toCloudRow`). `clave` = `id`, o `device_id` para `device_status`.
- 2xx = éxito; 401 → pedir token nuevo una vez y reintentar; cualquier otro error o falla de red → reintento con `backoffMs(attempts) = min(30 000 × 2^(attempts−1), 1 800 000)` ms.

---

## 6. Arquitectura del frontend

Dos frontends: el **renderer** de Electron (mostrador) y el **tablero web**.

### Rutas
| Ruta / vista | Página | Fuente de datos | Auth |
|---|---|---|---|
| Escritorio · `Vender` (inicial) | SellScreen | `menu:list`, `session:current`, `comanda:create` | ninguna (un usuario) |
| Escritorio · `Caja` | CashScreen | `session:*`, `retiro:*` | ninguna |
| Escritorio · `Historial` | HistoryScreen | `comanda:list/get/void` | ninguna |
| Escritorio · `Informes` | ReportsScreen | `report:get` | ninguna |
| Escritorio · `Menú` | MenuScreen | `menu:*` | ninguna |
| Escritorio · `Ajustes` | SettingsScreen | `cloud:*`, `sync:*`, `backup:*`, tema | ninguna |
| Web · `/` | Tablero (Día / Mes / Año) | vistas `report_daily_*`, `cash_sessions`, `comandas`, `device_status` | Google, solo el dueño |

Sin router: el escritorio guarda la pantalla activa en estado de `App.tsx`; la web es una sola vista
con pestañas. Cloudflare devuelve `index.html` en cualquier ruta (`single-page-application`).

### Estrategia de render
Todo se renderiza en el cliente. Escritorio: bundle local (`out/renderer`), CSP estricta, sin
contenido remoto. Web: SPA estática servida por Cloudflare; los datos se piden al abrir y al cambiar
de período o tocar `Actualizar` (sin caché propia; Supabase responde en vivo).

### Jerarquía de componentes
```
App (escritorio)
├── Header: nombre, aviso de reloj (isClockBehind), "Última sincronización: …", botón Modo oscuro
├── Nav: Vender · Caja · Historial · Informes · Menú · Ajustes
└── Pantalla activa
    SellScreen
    ├── Aviso "Abrí la caja para vender" (sin sesión) → botón "Ir a Caja"
    ├── Grilla de platos y bebidas (mosaicos ≥ 96 px) → diálogo "Guarnición" para platos
    └── CartPanel: líneas (+/−/quitar), total, medios de pago (3 botones), "Cobrar"

Tablero web
├── Encabezado: "Ventas", Última sincronización (+ aviso si > 24 h), Salir
├── Pestañas Día / Mes / Año + selector de fecha
├── Tarjetas: Total, Efectivo, Transferencia, Tarjeta, Retiros
├── Tabla de ítems (plato / guarnición / bebida, cantidad, total)
├── Cierres de caja (esperado, contado, diferencia)
└── Comandas (solo Día): número, hora, medio, total, "Anulada"
```

### Manejo de estado
- Estado del servidor (main o Supabase): se pide con una función por pantalla y se guarda en `useState`; tras una mutación exitosa se vuelve a pedir. Sin librería de caché: una sola fuente, latencia local de milisegundos.
- Estado del cliente: carrito y formularios en `useState` de la pantalla; la pantalla activa en `App.tsx`; el tema en `localStorage` (`nonna.theme`).
- Sin actualizaciones optimistas: SQLite responde en < 10 ms y la venta debe estar guardada antes de confirmarla.
- No va a estado global: precios (siempre del main), totales de caja (siempre recalculados), credenciales (nunca salen del main).

### Estados de carga, vacío y error
| Superficie | Cargando | Vacío | Error |
|---|---|---|---|
| Grilla de Vender | `Cargando…` | `Todavía no cargaste productos. Andá a Menú.` | mensaje + `Reintentar` |
| Menú | `Cargando…` | `Todavía no cargaste productos` | mensaje + `Reintentar` |
| Caja | `Cargando…` | estado cerrado con botón `Abrir caja` | mensaje + `Reintentar` |
| Historial | `Cargando…` | `No hay comandas con ese filtro` | mensaje + `Reintentar` |
| Informes (escritorio y web) | `Cargando…` | `Sin ventas en este período` | mensaje + `Reintentar` |
| Ajustes · nube | `Cargando…` | `Sin configurar` | mensaje del error de guardado |
| Web sin config | — | `Falta configurar la conexión` | — |

---

## 7. Sistema de diseño

Referencia: mostrador de rotisería — fondo crema cálido, acento terracota, alto contraste, todo grande.
Producido a partir de `knowledge/capabilities/styling.md` (sin `ui-ux-pro-max` en esta sesión).
Archivo de tokens: `src/renderer/src/theme.css` (emitido en §19.6).

### Colores
| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--primary` | #b4441b | #e8743f | botones principales, foco, pestaña activa |
| `--primary-fg` | #ffffff | #1a1612 | texto sobre primario |
| `--background` | #fffbf5 | #1a1612 | página |
| `--surface` | #ffffff | #252019 | tarjetas, paneles, diálogos |
| `--border` | #e7dccb | #3d352b | divisores, inputs |
| `--fg` | #2b2118 | #f5eee4 | texto |
| `--fg-muted` | #6b5d4f | #b8ac9c | texto secundario |
| `--destructive` | #b42318 | #f97066 | errores, anular, diferencia negativa |
| `--success` | #1f7a3f | #4ade80 | confirmaciones, diferencia ≥ 0 |
| `--warning` | #8a5a00 | #fbbf24 | aviso de reloj, datos desactualizados |

**Contraste** (WCAG 2.2 AA; ratios calculados con luminancia relativa): blanco sobre `#b4441b` ≈ 5.6:1;
`#6b5d4f` sobre `#fffbf5` ≈ 6.2:1; `#1a1612` sobre `#e8743f` ≈ 5.9:1. Texto `#2b2118` sobre `#fffbf5` ≈ 15:1.

### Tipografía
| Rol | Familia | Tamaño / interlineado | Peso | Tracking |
|---|---|---|---|---|
| Display (totales) | Segoe UI Variable / Segoe UI | 40 px / 48 px | 700 | -0.01em |
| Título | Segoe UI | 24 px / 32 px | 600 | 0 |
| Cuerpo y botones | Segoe UI | 18 px / 28 px | 400 (botones 600) | 0 |
| Pequeño | Segoe UI | 15 px / 22 px | 400 | 0 |
| Mono | Cascadia Mono, Consolas | 15 px | 400 | 0 |

**Fuentes:** fuentes del sistema que trae todo Windows 10/11 (y `system-ui` en el celular): no hay
archivos que descargar ni CDN, así la app nunca pide red para tipografía. Cifras con `tabular-nums`.

### Espaciado, radios, elevación
- Espaciado: base 4 px — 4, 8, 12, 16, 24, 32, 48, 64.
- Radios: 12 px botones e inputs, 16 px tarjetas y mosaicos, 9999 px insignias.
- Sombras: claro `0 1px 2px rgb(43 33 24 / 0.08), 0 2px 8px rgb(43 33 24 / 0.06)` en tarjetas; oscuro sin sombra, solo borde.
- Ancho: escritorio mínimo 1024 × 700, contenido a pantalla completa; web máx. 960 px. Breakpoints web: 640, 768, 1024 px (mobile-first).

### Movimiento
150 ms `ease-out` en cambios de color/opacidad (hover, presionado, aparición de avisos). Sin
desplazamientos ni animaciones decorativas. `prefers-reduced-motion: reduce` lleva todo a 0 ms.

### Estilo de componentes
Plano, cálido y legible a un metro: botones macizos de 56 px con texto de 18 px, mosaicos de producto
de 96 px con nombre y precio, un solo acento terracota para la acción principal de cada pantalla.
Si un componente nuevo necesita texto menor a 15 px o un objetivo menor a 44 px, no pertenece.

---

## 8. Autenticación y autorización

### Proveedor y razón
- **Escritorio:** sin cuentas ni contraseña (un solo usuario en la PC del local, pedido explícito).
- **Escritorio → nube:** una cuenta técnica de Supabase (email/contraseña, rol `device`) creada una vez por el instalador. Se carga en Ajustes; la contraseña se guarda cifrada con `safeStorage` de Electron (API asíncrona; las variantes síncronas están deprecadas en Electron 45).
- **Web:** Supabase Auth con Google, porque el dueño ya tiene cuenta Google y Supabase Auth vive junto a las políticas RLS.

### Flujos
- **Primer acceso web:** `Entrar con Google` → Google → Supabase. Si el email no está en `allowed_identities`, el hook *Before User Created* responde 403 y la cuenta **no se crea**; la web muestra `Esta cuenta no tiene acceso`.
- **Ingreso posterior:** la sesión persiste en `localStorage` (supabase-js `persistSession`, `autoRefreshToken`); al abrir se llama `rpc("nonna_role")`: `owner` → tablero; otro valor → `Esta cuenta no tiene acceso` y cierre de sesión.
- **Vencimiento:** supabase-js refresca el token; si falla, vuelve a `Entrar con Google`.
- **Salir:** botón `Salir` → `signOut()`.
- **Recuperar contraseña / registro / borrado de cuenta:** NOT APPLICABLE para el dueño (lo gestiona Google). La cuenta técnica se resetea desde el panel de Supabase y se vuelve a cargar en Ajustes.
- **Escritorio:** si la contraseña técnica deja de servir, la sincronización falla con `lastError` visible en Ajustes; las ventas siguen.

### Protección
| Superficie | Regla | Dónde se aplica |
|---|---|---|
| Lectura de tablas y vistas de la nube | `public.nonna_role() in ('owner','device')` | políticas RLS en `supabase/migrations/0001_nonna_init.sql` |
| Insert / update en la nube | `public.nonna_role() = 'device'` | RLS, mismo archivo |
| Delete en la nube | nadie (no hay política) | RLS |
| Alta de cuentas | email presente en `allowed_identities` | `public.hook_before_user_created` |
| Canales IPC | solo los de `IPC_CHANNELS` | `src/preload/index.ts` y `src/main/ipc.ts` |

**Regla:** la autorización está en Postgres (RLS), no en la web; ocultar botones no es un permiso.

### Roles y permisos
| Rol | Puede | No puede |
|---|---|---|
| owner (email Google del dueño) | leer todas las tablas y vistas | insertar, modificar, borrar |
| device (cuenta técnica de la PC) | insertar y actualizar `cash_sessions`, `comandas`, `comanda_lines`, `retiros`, `device_status`; leerlas (necesario para upsert) | borrar; leer `allowed_identities` |
| anon / cualquier otro | nada | todo |

### Sesiones
Web: JWT de Supabase en `localStorage` (no cookies, así que no hay CSRF que proteger); vida según el
proyecto Supabase (1 h por defecto) con refresh automático. Escritorio: token de la cuenta técnica en
memoria del proceso main, nunca en disco ni en el renderer.

### Aislamiento por filas
Un solo local, sin multi-tenant: el aislamiento es "solo estas dos identidades". Mecanismo: RLS
habilitado en cada tabla + `nonna_role()` (security definer, lee `allowed_identities` por el email del JWT)
+ `revoke all ... from anon`.

---

## 9. ORDEN DE CONSTRUCCIÓN

**Esta es la sección que el blueprint existe para producir.** Un constructor que sigue §9 al pie de la
letra y se detiene cuando cada gate pasa a verde entrega el proyecto.

### Reglas de un paso

1. **Una sentada por paso:** como máximo 5 archivos y 2–6 criterios de aceptación.
2. **Cuatro campos siempre:** `Do`, `Done when`, `Verify`, `Checkpoint`, en ese orden de ejecución.
3. **"Done when" observable y decidible por un script**, en forma EARS: **WHEN** `<disparador>` **THE SYSTEM SHALL** `<respuesta observable>`.
4. Prohibido "funciona", "se ve bien", "está implementado".
5. **`Verify` es shell literal** (Git Bash, desde `nonna/`); cada línea sale con 0 cuando el paso es correcto. Si algo no se puede verificar con un comando, va a §20.1.
6. Un paso termina cuando pasan sus `Verify` **y** los de los pasos anteriores siguen pasando.
7. **Checkpoint de este proyecto** (vive dentro de un repo padre — nunca `git init`, nunca `git add -A`):
   ```bash
   git add -- .
   git commit -m "E<épica>-T<tarea> nonna paso NN: <título>" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
   git tag nonna-NN-<slug>
   ```
   `git add -- .` y el pathspec `-- .` limitan todo a `nonna/`. El tag es el punto de retorno: si el paso
   siguiente sale mal, restaurar **solo esta carpeta** con `git checkout nonna-NN-<slug> -- .` desde
   `nonna/` (y borrar los archivos nuevos del paso fallido). **Nunca `git reset --hard`**: el repo padre
   tiene cambios sin commitear fuera de `nonna/` que se perderían.
8. **Nunca saltar pasos.** Si el paso 7 está bloqueado, parar y reportar.
9. **Ningún paso rompe un gate anterior.** No hay validación de variables de entorno al arrancar (la app de escritorio no lee secretos de entorno; la web tolera la falta de configuración), y el esquema local completo se crea en el paso 2.
10. **Nada de números derivados sin contar:** los gates afirman propiedades (cada tabla del esquema existe, total = suma de medios), no cantidades del blueprint.
11. **Errores esperados con código explícito:** `status=0; cmd || status=$?; test "$status" -eq N`. Nunca `!` ni `test $? -ne 0`.
12. **Cada chequeo en un medio que lo puede ver:** los tipos los decide `pnpm typecheck`; el SQL de la nube, un análisis estático en Vitest; el comportamiento, Vitest o Playwright.
13. **El ejecutable se corre en el paso que lo crea:** el paso 1 compila, ejecuta (`pnpm smoke`) y empaqueta y ejecuta (`release/win-unpacked/Nonna.exe --smoke`); en ambos el smoke abre una ventana oculta, carga el renderer y llama `window.nonna.invoke('app:version', null)` a través del preload (`ui=ok`).
14. **Ningún `Verify` depende de su propio Checkpoint:** no hay chequeos de estado git en los `Verify`; los de archivos commiteados viven en §20.1.

### Un paso, una unidad — la regla de conteo
**Un paso de §9 = una tarea de `tasks.json` = un bloque de tarea en un epic.** 18 pasos, divididos en
3 epics de 6 (rango legal para 18 pasos: 2 o 3 epics de 5–9): `01-base-y-ventas` (pasos 1–6),
`02-mostrador-y-respaldo` (7–12), `03-nube-y-entrega` (13–18).

### Mapa de pasos

| # | Paso | Depende de | Toca | Gate |
|---|---|---|---|---|
| 1 | Esqueleto Electron con IPC tipado y modo smoke | — | `src/main/index.ts`, `src/preload/index.ts`, `src/shared/ipc.ts`, `src/renderer/src/App.tsx`, `tests/unit/ipc-contract.test.ts` | `./release/win-unpacked/Nonna.exe --smoke` |
| 2 | Base local SQLite con migraciones | 1 | `src/main/db/schema.ts`, `src/main/db/client.ts`, `drizzle/**`, `src/main/index.ts`, `tests/unit/db.test.ts` | `pnpm test tests/unit/db.test.ts` + smoke `db=ok … ui=ok` |
| 3 | Servicio de menú y canales IPC | 2 | `src/main/services/menu.ts`, `src/main/ipc.ts`, `src/main/index.ts`, `src/shared/ipc.ts`, `tests/unit/menu.test.ts` | `pnpm test tests/unit/menu.test.ts` |
| 4 | Pantalla Menú, navegación y dinero | 3 | `src/renderer/src/App.tsx`, `src/renderer/src/screens/MenuScreen.tsx`, `src/shared/money.ts`, `tests/unit/money.test.ts`, `tests/e2e/desktop.menu.spec.ts` | `pnpm test:e2e tests/e2e/desktop.menu.spec.ts` |
| 5 | Servicio de caja y retiros | 3 | `src/main/services/cash.ts`, `src/shared/dates.ts`, `src/shared/ipc.ts`, `src/main/ipc.ts`, `tests/unit/cash.test.ts` | `pnpm test tests/unit/cash.test.ts` |
| 6 | Servicio de comandas y anulación | 5 | `src/main/services/comandas.ts`, `src/shared/cart.ts`, `src/shared/ipc.ts`, `src/main/ipc.ts`, `tests/unit/comandas.test.ts` | `pnpm test tests/unit/comandas.test.ts` |
| 7 | Pantalla Caja | 4, 5 | `src/renderer/src/screens/CashScreen.tsx`, `src/renderer/src/App.tsx`, `tests/e2e/desktop.cash.spec.ts` | `pnpm test:e2e tests/e2e/desktop.cash.spec.ts` |
| 8 | Pantalla Vender | 6, 7 | `src/renderer/src/screens/SellScreen.tsx`, `src/renderer/src/components/CartPanel.tsx`, `src/renderer/src/App.tsx`, `tests/e2e/desktop.sell.spec.ts` | `pnpm test:e2e tests/e2e/desktop.sell.spec.ts` |
| 9 | Historial y anulación | 8 | `src/renderer/src/screens/HistoryScreen.tsx`, `src/renderer/src/App.tsx`, `tests/e2e/desktop.history.spec.ts` | `pnpm test:e2e tests/e2e/desktop.history.spec.ts` |
| 10 | Servicio de informes | 6 | `src/shared/reports.ts`, `src/main/services/reports.ts`, `src/shared/ipc.ts`, `src/main/ipc.ts`, `tests/unit/reports.test.ts` | `pnpm test tests/unit/reports.test.ts` |
| 11 | Pantalla Informes, modo oscuro y aviso de reloj | 9, 10 | `src/renderer/src/screens/ReportsScreen.tsx`, `src/renderer/src/App.tsx`, `tests/e2e/desktop.reports.spec.ts`, `tests/e2e/desktop.theme.spec.ts` | `pnpm test:e2e tests/e2e/desktop.reports.spec.ts` |
| 12 | Copias de seguridad diarias | 10 | `src/main/services/backup.ts`, `src/shared/ipc.ts`, `src/main/ipc.ts`, `tests/unit/backup.test.ts` | `pnpm test tests/unit/backup.test.ts` |
| 13 | Esquema de nube, RLS y mapeo | 6 | `supabase/migrations/0001_nonna_init.sql`, `src/shared/cloud.ts`, `tests/unit/cloud-sql.test.ts` | `pnpm test tests/unit/cloud-sql.test.ts` |
| 14 | Motor de sincronización con outbox | 12, 13 | `src/main/services/sync.ts`, `src/main/services/cash.ts`, `src/main/services/comandas.ts`, `tests/helpers/fake-supabase.ts`, `tests/unit/sync.test.ts` | `pnpm test tests/unit/sync.test.ts` |
| 15 | Ajustes: nube, sincronización y copias | 11, 14 | `src/shared/ipc.ts`, `src/main/ipc.ts`, `src/renderer/src/screens/SettingsScreen.tsx`, `src/renderer/src/App.tsx`, `tests/e2e/desktop.settings.spec.ts` | `pnpm test:e2e tests/e2e/desktop.settings.spec.ts` |
| 16 | Datos y acceso del tablero web | 10, 13 | `web/src/data.ts`, `web/src/auth.ts`, `web/src/mock.ts`, `web/src/env.d.ts`, `tests/unit/web-data.test.ts` | `pnpm test tests/unit/web-data.test.ts` |
| 17 | Interfaz del tablero web | 16 | `web/src/main.tsx`, `web/src/App.tsx`, `tests/e2e/web.dashboard.spec.ts` | `pnpm test:e2e:web tests/e2e/web.dashboard.spec.ts` |
| 18 | Instalador y guías | 15, 17 | `docs/instalacion.md`, `docs/puesta-en-marcha.md` | `pnpm dist` + `Nonna.exe --smoke` |

---

#### Step 1 — Esqueleto Electron con IPC tipado y modo smoke

**Do**
Crear el proceso main, el preload con sandbox, el contrato IPC y el componente raíz. Los cuerpos
literales completos están en `epics/01-base-y-ventas.md`, tarea E1-T1. Resumen del contrato:
- `src/shared/ipc.ts` — `ErrorCode`, `Result<T>`, `ok`, `fail`, `PAYMENT_METHODS`, `MENU_KINDS`, `IpcContract` con `app:version`, `IPC_CHANNELS`, la prueba de tipos `ALL_CHANNELS_LISTED`, `IpcHandlers`, `NonnaBridge` y `declare global { interface Window { nonna: NonnaBridge } }`.
- `src/preload/index.ts` — expone `window.nonna.invoke`, rechaza canales fuera de `IPC_CHANNELS`. Solo importa `electron` y `../shared/ipc.ts`.
- `src/main/index.ts` — respeta `NONNA_DATA_DIR` (`app.setPath("userData", …)`), bloqueo de instancia única, ventana 1280×800 (mín. 1024×700) con `sandbox: true`, `contextIsolation: true`, preload `../preload/index.cjs`, bloquea navegación y `window.open`, registra handlers; con `--smoke` (datos en `.tmp/smoke/userData` si no hay `NONNA_DATA_DIR`) escribe `.tmp/smoke/smoke.txt` (`STARTED`), registra el IPC, abre una ventana **oculta** con las mismas `webPreferences`, espera `loadFile` del renderer, ejecuta en la página `window.nonna.invoke('app:version', null).then((r) => r.ok === true)` y solo si da `true` agrega `NONNA_SMOKE_OK version=<v> db=skipped ui=ok` y sale con `app.exit(0)`; si no, `NONNA_SMOKE_FAIL …` y `app.exit(1)`. Así preload, `window.nonna` y renderer quedan probados desde el paso 1, también en el empaquetado.
- `src/renderer/src/App.tsx` — muestra "Nonna" y la versión (`data-testid="app-version"`) pedida por `app:version`. `main.tsx`, `index.html` y los CSS ya llegaron con el workspace (§19.6).
- `tests/unit/ipc-contract.test.ts` — canales únicos, sobre `ok`/`fail`, y `// @ts-expect-error` sobre un `IpcHandlers` incompleto (lo decide `pnpm typecheck`).

**Done when**
- [ ] WHEN `pnpm typecheck` runs THE SYSTEM SHALL exit 0, including the `@ts-expect-error` proof that an `IpcHandlers` map missing a channel does not compile.
- [ ] WHEN `pnpm test tests/unit/ipc-contract.test.ts` runs THE SYSTEM SHALL exit 0 with every channel of `IPC_CHANNELS` listed exactly once and `ok`/`fail` returning the `{ ok, data }` / `{ ok, error: { code, message } }` envelope.
- [ ] WHEN `pnpm build` runs THE SYSTEM SHALL write `out/main/index.js`, `out/preload/index.cjs` and `out/renderer/index.html`.
- [ ] WHEN `pnpm smoke` runs after the build THE SYSTEM SHALL exit 0 and write a `NONNA_SMOKE_OK` line containing `ui=ok` to `.tmp/smoke/smoke.txt`, proving a hidden window loaded the built renderer and `window.nonna.invoke('app:version', null)` returned `{ ok: true }` through the preload.
- [ ] WHEN `pnpm pack:dir` runs and `./release/win-unpacked/Nonna.exe --smoke` is executed THE SYSTEM SHALL exit 0 and rewrite `.tmp/smoke/smoke.txt` with a `NONNA_SMOKE_OK` line containing `ui=ok`.
- [ ] WHEN `pnpm lint` runs THE SYSTEM SHALL exit 0 with zero errors and zero warnings.

**Verify**
```bash
pnpm typecheck                                   # expect: exit 0
pnpm lint                                        # expect: exit 0
pnpm test tests/unit/ipc-contract.test.ts        # expect: exit 0, 0 failed
pnpm build                                       # expect: exit 0
test -f out/main/index.js                        # expect: exit 0
test -f out/preload/index.cjs                    # expect: exit 0
test -f out/renderer/index.html                  # expect: exit 0
rm -f .tmp/smoke/smoke.txt
pnpm smoke                                       # expect: exit 0 — corre el main compilado
grep -q "^NONNA_SMOKE_OK .*ui=ok" .tmp/smoke/smoke.txt   # expect: exit 0
pnpm pack:dir                                    # expect: exit 0 — release/win-unpacked/
rm -f .tmp/smoke/smoke.txt
./release/win-unpacked/Nonna.exe --smoke         # expect: exit 0 — corre el ejecutable empaquetado
grep -q "^NONNA_SMOKE_OK .*ui=ok" .tmp/smoke/smoke.txt   # expect: exit 0
```

**Checkpoint**
```bash
git add -- .
git commit -m "E1-T1 nonna paso 01: esqueleto Electron con IPC tipado y modo smoke" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-01-scaffold
```

---

#### Step 2 — Base local SQLite con migraciones

**Do**
Cuerpos literales en `epics/01-base-y-ventas.md`, tarea E1-T2.
- `src/main/db/schema.ts` — las siete tablas de §4 con Drizzle (`sqliteTable`), índices y `check`.
- `src/main/db/client.ts` — `openDatabase(file, migrationsFolder)`: `journal_mode = WAL` (archivo), `foreign_keys = ON`, `busy_timeout = 5000`, `drizzle({ client, schema })`, `migrate()`; exporta `Db` y `DbHandle`.
- `drizzle/**` — la migración que emite `pnpm db:generate` para este esquema (nombre elegido por drizzle-kit) y `drizzle/meta/`.
- `src/main/index.ts` — resuelve la carpeta de migraciones (`app.isPackaged ? join(process.resourcesPath, "drizzle") : join(app.getAppPath(), "drizzle")`) y la base (`join(app.getPath("userData"), "nonna.db")`); en `--smoke` abre `.tmp/smoke/smoke.db`, cuenta filas de `menu_items`, mantiene la prueba de ventana oculta del paso 1 y escribe `db=ok … ui=ok`.
- `tests/unit/db.test.ts` — columnas reales = columnas del esquema por tabla (vía `getTableConfig`), reapertura de archivo con datos, WAL y FK.

**Done when**
- [ ] WHEN `pnpm db:generate` runs on the step-2 schema THE SYSTEM SHALL exit 0 and write the SQL migration and `drizzle/meta/_journal.json` into `drizzle/`.
- [ ] WHEN `pnpm test tests/unit/db.test.ts` applies the migrations to an in-memory database THE SYSTEM SHALL find every table declared in `src/main/db/schema.ts` with exactly the columns the schema declares.
- [ ] WHEN a database file written by a previous run is reopened by `openDatabase` THE SYSTEM SHALL return the previously written rows intact, report `journal_mode` `wal` and `foreign_keys` `1`.
- [ ] WHEN a `comandas` row references a `session_id` that does not exist THE SYSTEM SHALL reject the insert with error code `SQLITE_CONSTRAINT_FOREIGNKEY`.
- [ ] WHEN `pnpm smoke` runs after `pnpm build` THE SYSTEM SHALL exit 0 and write `db=ok` and `ui=ok` on the `NONNA_SMOKE_OK` line of `.tmp/smoke/smoke.txt`, proving `better-sqlite3` loads inside Electron.
- [ ] WHEN `./release/win-unpacked/Nonna.exe --smoke` runs after `pnpm pack:dir` THE SYSTEM SHALL exit 0 and write `db=ok` and `ui=ok`, proving the packaged app finds its native module and the `drizzle` migrations under `resources`.

**Verify**
```bash
pnpm db:generate                                          # expect: exit 0
test -f drizzle/meta/_journal.json                        # expect: exit 0
pnpm test tests/unit/db.test.ts                           # expect: exit 0, 0 failed
pnpm typecheck                                            # expect: exit 0
pnpm lint                                                 # expect: exit 0
pnpm build                                                # expect: exit 0
rm -f .tmp/smoke/smoke.txt
pnpm smoke                                                # expect: exit 0
grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt    # expect: exit 0 — better-sqlite3 dentro de Electron
pnpm pack:dir                                             # expect: exit 0
rm -f .tmp/smoke/smoke.txt
./release/win-unpacked/Nonna.exe --smoke                  # expect: exit 0
grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt    # expect: exit 0 — módulo nativo y migraciones empaquetados
```

**Checkpoint**
```bash
git add -- .
git commit -m "E1-T2 nonna paso 02: base local SQLite con migraciones" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-02-local-db
```

---

#### Step 3 — Servicio de menú y canales IPC

**Do**
- `src/main/services/menu.ts` — `listMenu(db, input)`, `createMenuItem(db, input, now)`, `updateMenuItem(db, input, now)`, `setMenuItemActive(db, input, now)`; zod: `kind` ∈ `MENU_KINDS`, `name` recortado 1..60, `priceCents` entero 0..100 000 000, `sortOrder` entero ≥ 0; `name_key = name.trim().toLowerCase()`; duplicado por (kind, name_key) entre **todos** los ítems (activos o no) → `DUPLICATE_NAME`. Mapea filas a `MenuItem`.
- `src/main/ipc.ts` (nuevo) — `export function registerIpc(deps: { db: Db; version: string }): void` con un objeto `const handlers: IpcHandlers = { … }` (mueve `app:version` desde `index.ts`), envoltura `try/catch` → `fail("INTERNAL", "Error inesperado")`, `ipcMain.handle` por cada canal de `IPC_CHANNELS`. Cada handler pasa `new Date()` como `now`.
- `src/main/index.ts` — abre la base real al iniciar y llama `registerIpc`; en `--smoke` llama `registerIpc({ db: handle.db, version: app.getVersion() })` con la base del smoke (nunca la real) antes de la prueba de ventana oculta.
- `src/shared/ipc.ts` — agrega `MenuItem` y los canales `menu:list`, `menu:create`, `menu:update`, `menu:setActive` (§5).
- `tests/unit/menu.test.ts`.

**Done when**
- [ ] WHEN `createMenuItem` receives `{ kind: "dish", name: "Pollo al spiedo", priceCents: 850000 }` THE SYSTEM SHALL insert one active `menu_items` row with a UUID `id` and return it inside `{ ok: true, data }`.
- [ ] WHEN `createMenuItem` or `updateMenuItem` receives a name already used by another item of the same kind, compared trimmed and case-insensitive THE SYSTEM SHALL return `{ ok: false, error: { code: "DUPLICATE_NAME" } }` and write nothing.
- [ ] WHEN `createMenuItem` receives a negative or non-integer `priceCents`, an empty name or an unknown `kind` THE SYSTEM SHALL return error code `VALIDATION` and write nothing.
- [ ] WHEN `setMenuItemActive` sets `active: false` on an item THE SYSTEM SHALL keep the row, and `listMenu` with `includeInactive: false` SHALL omit it while `includeInactive: true` SHALL return it.
- [ ] WHEN `pnpm typecheck` runs THE SYSTEM SHALL exit 0 with the handler map in `src/main/ipc.ts` typed as `IpcHandlers`, so a channel without a handler fails compilation.

**Verify**
```bash
pnpm test tests/unit/menu.test.ts                # expect: exit 0, 0 failed
pnpm test tests/unit/ipc-contract.test.ts        # expect: exit 0
pnpm typecheck                                   # expect: exit 0
pnpm lint                                        # expect: exit 0
pnpm build                                       # expect: exit 0
rm -f .tmp/smoke/smoke.txt
pnpm smoke                                       # expect: exit 0
grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt   # expect: exit 0
```

**Checkpoint**
```bash
git add -- .
git commit -m "E1-T3 nonna paso 03: servicio de menu y canales IPC" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-03-menu-service
```

---

#### Step 4 — Pantalla Menú, navegación y dinero

**Do**
- `src/shared/money.ts` — `formatCents(cents: number): string` sin `Intl`: signo `-` delante si es negativo, `$ `, miles con `.`, dos decimales con `,` (`123450` → `$ 1.234,50`; `-200000` → `-$ 2.000,00`). `parsePesos(input: string): number | null`: acepta dígitos con miles opcionales `.` en grupos de tres y hasta dos decimales tras `,`; espacios y `$` iniciales se ignoran; cualquier otra cosa (incluido `1.5` y negativos) → `null`.
- `src/renderer/src/App.tsx` — encabezado con "Nonna" y barra de navegación de seis botones (`Vender`, `Caja`, `Historial`, `Informes`, `Menú`, `Ajustes`, ≥ 48 px, `aria-current="page"` en la activa). Las pantallas aún no construidas muestran `Esta sección se completa más adelante.`. Mantiene `data-testid="app-version"` en el encabezado.
- `src/renderer/src/screens/MenuScreen.tsx` — lista agrupada por tipo (Platos, Guarniciones, Bebidas) con nombre, precio (`formatCents`) e insignia `Inactivo`; filtro `Solo activos` (marcado por defecto); formulario `Nuevo producto` (tipo, nombre, precio) y edición en línea; botón `Desactivar`/`Activar`. Error de precio: `Precio inválido`.
- `tests/unit/money.test.ts`, `tests/e2e/desktop.menu.spec.ts` (usa `./fixtures.ts`; relanza con `launchApp(dataDir)` para la persistencia).

**Done when**
- [ ] WHEN `pnpm test tests/unit/money.test.ts` runs THE SYSTEM SHALL exit 0 asserting `formatCents(123450)` is `"$ 1.234,50"`, `formatCents(0)` is `"$ 0,00"`, `parsePesos("1.234,5")` is `123450`, `parsePesos("850")` is `85000` and `parsePesos("1.5")` and `parsePesos("-3")` are `null`.
- [ ] WHEN the menu e2e creates a dish "Milanesa napolitana" at "9.500" through the Menú screen THE SYSTEM SHALL list it with the text `$ 9.500,00` and it SHALL still be listed after the app is relaunched on the same data directory.
- [ ] WHEN the user deactivates that dish THE SYSTEM SHALL show it with the label `Inactivo` only when the `Solo activos` filter is unchecked.
- [ ] WHEN a price input contains `abc` and the user saves THE SYSTEM SHALL show the error text `Precio inválido` and create no item.
- [ ] WHEN the app shell renders THE SYSTEM SHALL expose navigation buttons with accessible names `Vender`, `Caja`, `Historial`, `Informes`, `Menú` and `Ajustes`, each at least 48 px tall.

**Verify**
```bash
pnpm test tests/unit/money.test.ts                    # expect: exit 0, 0 failed
pnpm typecheck                                        # expect: exit 0
pnpm lint                                             # expect: exit 0
pnpm build                                            # expect: exit 0
pnpm test:e2e tests/e2e/desktop.menu.spec.ts          # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -- .
git commit -m "E1-T4 nonna paso 04: pantalla Menu, navegacion y dinero" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-04-menu-ui
```

---

#### Step 5 — Servicio de caja y retiros

**Do**
- `src/shared/dates.ts` — `businessDateOf(d: Date): string` (componentes locales, `YYYY-MM-DD`); `rangeFor(period, key)` → `{ from, to }` inclusivo (`day` `2026-12-05`, `month` `2026-12`, `year` `2026`); `isClockBehind(now: Date, latestIso: string | null): boolean` (true si `now` < último − 5 min); `formatDateTime(iso)` → `dd/mm/aaaa hh:mm` local y `formatTime(iso)` → `hh:mm`, sin `Intl`.
- `src/main/services/cash.ts` — `getCurrentSession(db)`, `openSession(db, input, now)`, `closeSession(db, input, now)`, `listSessions(db, input)`, `createRetiro(db, input, now)`, `listRetiros(db, input)` con las reglas de caja de §4 y los errores de §5. `SessionSummary.byPayment` suma comandas no anuladas por medio.
- `src/shared/ipc.ts` — `CashSession`, `SessionSummary`, `Retiro` y los seis canales `session:*`/`retiro:*`.
- `src/main/ipc.ts` — sus handlers.
- `tests/unit/cash.test.ts` — inserta comandas directamente con drizzle cuando necesita ventas (el servicio de comandas llega en el paso 6).

**Done when**
- [ ] WHEN `openSession` runs with `openingCents: 0` and no session is open THE SYSTEM SHALL create one `cash_sessions` row whose `business_date` is the device-local date of `opened_at`.
- [ ] WHEN `openSession` runs while another session is open THE SYSTEM SHALL return error code `SESSION_ALREADY_OPEN` and leave exactly one open session.
- [ ] WHEN `createRetiro` receives an amount greater than the current expected cash, or an empty reason THE SYSTEM SHALL return error code `INSUFFICIENT_CASH` or `VALIDATION` respectively and write no `retiros` row.
- [ ] WHEN `closeSession` runs on a session with fondo 10000, cash comandas totalling 50000, a voided cash comanda of 7000, a transferencia comanda of 30000 and retiros of 15000 THE SYSTEM SHALL store `expected_cents` 45000 and `difference_cents` equal to `countedCents` minus 45000.
- [ ] WHEN a session opened at 23:30 local time is closed at 01:15 the next day THE SYSTEM SHALL keep `business_date` equal to the opening date.
- [ ] WHEN `isClockBehind` compares a device time more than 5 minutes earlier than the latest recorded comanda THE SYSTEM SHALL return `true`, and `false` otherwise.

**Verify**
```bash
pnpm test tests/unit/cash.test.ts                # expect: exit 0, 0 failed
pnpm typecheck                                   # expect: exit 0
pnpm lint                                        # expect: exit 0
pnpm build                                       # expect: exit 0
```

**Checkpoint**
```bash
git add -- .
git commit -m "E1-T5 nonna paso 05: servicio de caja y retiros" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-05-cash-service
```

---

#### Step 6 — Servicio de comandas y anulación

**Do**
- `src/shared/cart.ts` — `lineTotalCents(itemUnitCents, garnishUnitCents, quantity)`, `cartTotalCents(lines)`, y helpers de carrito para el renderer: `addToCart(cart, item, garnish | null)` (misma combinación plato+guarnición suma 1 a la cantidad, tope 99), `changeQuantity`, `removeLine`. Puros, sin I/O.
- `src/main/services/comandas.ts` — `createComanda`, `voidComanda`, `listComandas`, `getComanda` según §5. `listComandas`: orden `created_at` descendente; `query` coincide con el número exacto o con `item_name`/`garnish_name` (`like`, sin distinguir mayúsculas); `total` = cantidad que cumple el filtro. `Comanda.sessionClosed` = la sesión tiene `closed_at`.
- `src/shared/ipc.ts` — `ComandaLine`, `Comanda`, `ComandaQuery` y los cuatro canales `comanda:*`.
- `src/main/ipc.ts` — sus handlers.
- `tests/unit/comandas.test.ts`.

**Done when**
- [ ] WHEN `createComanda` receives one line of 2 × a dish priced 850000 with a guarnición priced 200000 paid `efectivo` THE SYSTEM SHALL store `total_cents` 2100000 and a line snapshotting `item_name`, `garnish_name`, `item_unit_cents` 850000, `garnish_unit_cents` 200000 and `line_total_cents` 2100000.
- [ ] WHEN the dish price is later changed to 990000 THE SYSTEM SHALL keep the stored comanda and line amounts unchanged.
- [ ] WHEN `createComanda` runs with no open session THE SYSTEM SHALL return error code `NO_OPEN_SESSION` and write no row.
- [ ] WHEN a line references an inactive item, uses a guarnición on a drink, or has quantity 0 THE SYSTEM SHALL return error code `INACTIVE_ITEM`, `VALIDATION` or `VALIDATION` respectively and write no row.
- [ ] WHEN `voidComanda` runs on a comanda of the open session THE SYSTEM SHALL set `voided_at` and keep the row, and WHEN it runs again THE SYSTEM SHALL return `ALREADY_VOIDED`.
- [ ] WHEN `voidComanda` targets a comanda whose session is closed THE SYSTEM SHALL return error code `SESSION_CLOSED` and leave the row unchanged.

**Verify**
```bash
pnpm test tests/unit/comandas.test.ts            # expect: exit 0, 0 failed
pnpm test tests/unit/cash.test.ts                # expect: exit 0 — sigue verde
pnpm typecheck                                   # expect: exit 0
pnpm lint                                        # expect: exit 0
pnpm build                                       # expect: exit 0
```

**Checkpoint**
```bash
git add -- .
git commit -m "E1-T6 nonna paso 06: servicio de comandas y anulacion" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-06-comanda-service
```

---

#### Step 7 — Pantalla Caja

**Do**
- `src/renderer/src/screens/CashScreen.tsx` — cerrada: campo `Fondo inicial` (acepta `0`) y botón `Abrir caja`. Abierta: texto `Caja abierta`, fecha comercial, tarjetas `Efectivo`, `Transferencia`, `Tarjeta` (`data-testid` `total-efectivo`, `total-transferencia`, `total-tarjeta`), `Efectivo esperado` (`data-testid="efectivo-esperado"`), lista de retiros (hora + motivo + monto), botón `Retiro` que abre un diálogo con `Monto` y `Motivo` (error `Ingresá un motivo`), botón `Cerrar caja` que pide `Contado` y muestra `Esperado …`, `Contado …`, `Diferencia …` (destructive si negativa) antes de confirmar con `Confirmar cierre`.
- `src/renderer/src/App.tsx` — monta CashScreen en `Caja`.
- `tests/e2e/desktop.cash.spec.ts`.

**Done when**
- [ ] WHEN no session is open and the user enters fondo inicial `0` and presses `Abrir caja` THE SYSTEM SHALL show the status text `Caja abierta` and totals of `$ 0,00` for `Efectivo`, `Transferencia` and `Tarjeta`.
- [ ] WHEN the user registers a `Retiro` of `1.500` with motivo `Compra de pan` on a session opened with fondo `2.000` THE SYSTEM SHALL list it with its time and reason and lower `Efectivo esperado` to `$ 500,00`.
- [ ] WHEN the user submits a retiro with an empty motivo THE SYSTEM SHALL show the error text `Ingresá un motivo` and add no retiro.
- [ ] WHEN the user presses `Cerrar caja` and enters `0` contado on a session with fondo `2.000` and no sales or retiros THE SYSTEM SHALL show `Esperado $ 2.000,00`, `Contado $ 0,00` and `Diferencia -$ 2.000,00`, and after `Confirmar cierre` SHALL show the `Abrir caja` button again.

**Verify**
```bash
pnpm typecheck                                        # expect: exit 0
pnpm lint                                             # expect: exit 0
pnpm build                                            # expect: exit 0
pnpm test:e2e tests/e2e/desktop.cash.spec.ts          # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -- .
git commit -m "E2-T1 nonna paso 07: pantalla Caja" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-07-cash-ui
```

---

#### Step 8 — Pantalla Vender

**Do**
- `src/renderer/src/screens/SellScreen.tsx` — sin sesión: `Abrí la caja para vender` + botón `Ir a Caja`. Con sesión: grilla de mosaicos (platos y bebidas activos; nombre + precio). Tocar un plato abre el diálogo `Guarnición` con un botón por guarnición activa (nombre + `+ precio`) y `Sin guarnición`; tocar una bebida la agrega directo. Tras cobrar, aviso en región `aria-live`: `Comanda #N guardada`.
- `src/renderer/src/components/CartPanel.tsx` — líneas (nombre, guarnición, cantidad con `+`/`−`, total de línea, `Quitar`), total (`data-testid="cart-total"`), tres botones de medio de pago (`Efectivo`, `Transferencia`, `Tarjeta`, `aria-pressed`), `Cobrar` deshabilitado con carrito vacío, sin medio elegido o sin sesión. Precios del carrito con `cart.ts` (solo para mostrar; el main recalcula).
- `src/renderer/src/App.tsx` — `Vender` como pantalla inicial; navegar a Caja desde Vender.
- `tests/e2e/desktop.sell.spec.ts` — prepara menú y sesión con `invoke(...)`.

**Done when**
- [ ] WHEN no session is open THE SYSTEM SHALL show on Vender the text `Abrí la caja para vender` with a button `Ir a Caja` that opens Caja, and SHALL disable `Cobrar`.
- [ ] WHEN the user taps a dish tile, picks a guarnición, repeats both taps and chooses `Efectivo` THE SYSTEM SHALL show a cart total equal to 2 × (dish price + guarnición price) and enable `Cobrar`.
- [ ] WHEN the user presses `Cobrar` THE SYSTEM SHALL save the comanda, show `Comanda #1 guardada`, empty the cart, and Caja SHALL show that total under `Efectivo`.
- [ ] WHEN the cart is empty or no payment method is chosen THE SYSTEM SHALL keep `Cobrar` disabled.
- [ ] WHEN a dish is added with `Sin guarnición` THE SYSTEM SHALL price the line at the dish price only.

**Verify**
```bash
pnpm typecheck                                        # expect: exit 0
pnpm lint                                             # expect: exit 0
pnpm build                                            # expect: exit 0
pnpm test:e2e tests/e2e/desktop.sell.spec.ts          # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -- .
git commit -m "E2-T2 nonna paso 08: pantalla Vender" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-08-sell-ui
```

---

#### Step 9 — Historial y anulación

**Do**
- `src/renderer/src/screens/HistoryScreen.tsx` — filtros `Desde`/`Hasta` (por defecto hoy), `Buscar` (texto), medio de pago; lista paginada (`Ver más`) con `#número`, hora, medio, total e insignia `Anulada`; detalle en diálogo con líneas; botón `Anular comanda` solo si `!sessionClosed && !voidedAt`, con confirmación (`Motivo (opcional)`, `Confirmar anulación`).
- `src/renderer/src/App.tsx` — monta HistoryScreen.
- `tests/e2e/desktop.history.spec.ts` — prepara datos con `invoke(...)`, incluida una sesión cerrada con una comanda.

**Done when**
- [ ] WHEN two comandas exist for today THE SYSTEM SHALL list both on Historial, newest first, each showing number, time, payment method and total.
- [ ] WHEN the user types an item name in `Buscar` THE SYSTEM SHALL show only comandas containing a line with that item or guarnición.
- [ ] WHEN the user opens a comanda of the open session, presses `Anular comanda` and confirms THE SYSTEM SHALL mark it with the label `Anulada`, keep it listed, and Caja SHALL exclude its amount from the totals.
- [ ] WHEN a comanda belongs to a closed session THE SYSTEM SHALL not show the `Anular comanda` button in its detail.

**Verify**
```bash
pnpm typecheck                                        # expect: exit 0
pnpm lint                                             # expect: exit 0
pnpm build                                            # expect: exit 0
pnpm test:e2e tests/e2e/desktop.history.spec.ts       # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -- .
git commit -m "E2-T3 nonna paso 09: historial y anulacion" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-09-history-ui
```

---

#### Step 10 — Servicio de informes

**Do**
- `src/shared/reports.ts` — tipos `ReportPeriod = "day" | "month" | "year"`, `DailyPaymentRow { businessDate, paymentMethod, comandas, totalCents }`, `DailyItemRow { businessDate, kind: MenuKind, name, quantity, totalCents }`, `DailyRetiroRow { businessDate, count, totalCents }`, `ReportItem { kind, name, quantity, totalCents }`, `Report { period, key, from, to, totalCents, comandasCount, byPayment: Record<PaymentMethod, { comandas, totalCents }>, items: ReportItem[], retiros: { count, totalCents }, closings: CashSession[] }`, y `buildReport({ period, key, payments, items, retiros, closings })`: suma filas diarias dentro de `rangeFor(period, key)`, agrupa ítems por (kind, name), ordena por kind (`dish`, `garnish`, `drink`) y luego `name.localeCompare(other, "es")`. **Nunca ordena por cantidad** (ranking fuera de alcance). Lo usan escritorio y web.
- `src/main/services/reports.ts` — `getReport(db, input)`: valida `period`/`key` (formatos `YYYY-MM-DD`, `YYYY-MM`, `YYYY`), arma las filas diarias con SQL `group by` sobre comandas **no anuladas** del rango (por `business_date` de la comanda, que es el de la sesión): pagos por medio; ítems = cada línea aporta su plato/bebida (`item_unit_cents × quantity`) y, si tiene, su guarnición como `garnish` (`garnish_unit_cents × quantity`); retiros por día; cierres = sesiones cerradas del rango. Llama `buildReport`.
- `src/shared/ipc.ts` — canal `report:get`; `src/main/ipc.ts` — su handler.
- `tests/unit/reports.test.ts` — crea datos con los servicios de los pasos 3, 5 y 6 sobre `openDatabase(":memory:", "drizzle")`.

**Done when**
- [ ] WHEN `getReport` runs for a day with comandas paid in each method THE SYSTEM SHALL return `totalCents` equal to the sum of `byPayment` totals and equal to the sum of every `items` total.
- [ ] WHEN a comanda of that day is voided THE SYSTEM SHALL exclude its amount and its line quantities from the report.
- [ ] WHEN a dish was sold 3 times with guarnición "Papas fritas" and 2 times without THE SYSTEM SHALL report quantity 5 for the dish and quantity 3 for "Papas fritas" as a `garnish` item.
- [ ] WHEN `getReport` runs for month `2026-12` THE SYSTEM SHALL include every day of that month and no comanda from `2026-11-30` or `2027-01-01`.
- [ ] WHEN a session opened on `2026-12-05` has a comanda created at 00:40 on `2026-12-06` THE SYSTEM SHALL count it in the `2026-12-05` day report.
- [ ] WHEN `items` are returned THE SYSTEM SHALL order them by kind (`dish`, `garnish`, `drink`) and then by name, never by quantity.

**Verify**
```bash
pnpm test tests/unit/reports.test.ts             # expect: exit 0, 0 failed
pnpm typecheck                                   # expect: exit 0
pnpm lint                                        # expect: exit 0
pnpm build                                       # expect: exit 0
```

**Checkpoint**
```bash
git add -- .
git commit -m "E2-T4 nonna paso 10: servicio de informes" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-10-reports-service
```

---

#### Step 11 — Pantalla Informes, modo oscuro y aviso de reloj

**Do**
- `src/renderer/src/screens/ReportsScreen.tsx` — pestañas `Día`, `Mes`, `Año` (≥ 48 px) con selector (fecha / mes / año, por defecto hoy); tarjetas `Total` (`data-testid="report-total"`), `Efectivo`, `Transferencia`, `Tarjeta`, `Retiros`; tabla `Platos`, `Guarniciones`, `Bebidas` con cantidad y total; lista de cierres (esperado, contado, diferencia). Vacío: `Sin ventas en este período`.
- `src/renderer/src/App.tsx` — monta ReportsScreen; botón `Modo oscuro` / `Modo claro` (`aria-pressed`) en el encabezado que alterna la clase `dark` en `<html>` y guarda `localStorage["nonna.theme"]` (`"dark"` o `"light"`); aviso `La fecha u hora del equipo parece atrasada` (color warning, `role="alert"`) cuando `isClockBehind(new Date(), últimaComanda.createdAt)` con la comanda más reciente de `comanda:list` (`limit: 1`, `includeVoided: true`).
- `tests/e2e/desktop.reports.spec.ts`, `tests/e2e/desktop.theme.spec.ts`.

**Done when**
- [ ] WHEN the user opens Informes after selling one dish in `Efectivo` and one drink in `Tarjeta` THE SYSTEM SHALL show a `Día` total equal to both sales, the per-method totals, and one row per item with its quantity.
- [ ] WHEN the user switches to `Mes` and to `Año` THE SYSTEM SHALL show totals that include today's sales.
- [ ] WHEN the selected day has no sales THE SYSTEM SHALL show the text `Sin ventas en este período`.
- [ ] WHEN the user presses `Modo oscuro` THE SYSTEM SHALL add the `dark` class to `<html>`, and after a relaunch on the same data directory the class SHALL still be present.
- [ ] WHEN the app starts for the first time THE SYSTEM SHALL render in light mode with no `dark` class on `<html>`.

**Verify**
```bash
pnpm typecheck                                        # expect: exit 0
pnpm lint                                             # expect: exit 0
pnpm build                                            # expect: exit 0
pnpm test:e2e tests/e2e/desktop.reports.spec.ts       # expect: exit 0, 0 failed
pnpm test:e2e tests/e2e/desktop.theme.spec.ts         # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -- .
git commit -m "E2-T5 nonna paso 11: informes, modo oscuro y aviso de reloj" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-11-reports-ui
```

---

#### Step 12 — Copias de seguridad diarias

**Do**
- `src/main/services/backup.ts` — `export const BACKUP_RETENTION = 30`; `backupFileName(d: Date)` → `nonna-YYYY-MM-DD.db` (fecha local); `runDailyBackup({ sqlite, backupDir, now })` crea el archivo del día con `sqlite.backup(destino)` (API de copia en línea de better-sqlite3) solo si no existe; `runManualBackup(...)` lo crea o reemplaza (copia a `.tmp` en la misma carpeta y renombra); ambas aplican la retención: borran los archivos que coinciden con `^nonna-\d{4}-\d{2}-\d{2}\.db$` más viejos hasta dejar `BACKUP_RETENTION`, y nunca tocan otros archivos; `getBackupStatus(backupDir)`.
- `src/shared/ipc.ts` — `BackupStatus` y canales `backup:status`, `backup:run`, `backup:openFolder`.
- `src/main/ipc.ts` — handlers (`openFolder` usa `shell.openPath`); `registerIpc` corre `runDailyBackup` al iniciar (sin bloquear la ventana) y después de cada `session:close` exitoso. Carpeta: `join(app.getPath("userData"), "backups")` — con `NONNA_DATA_DIR` queda dentro de esa carpeta.
- `tests/unit/backup.test.ts` — base en archivo temporal (`mkdtempSync`).

**Done when**
- [ ] WHEN `runDailyBackup` runs twice on the same local day THE SYSTEM SHALL leave exactly one file named `nonna-YYYY-MM-DD.db` for that day in the backup directory.
- [ ] WHEN the backup file is opened with `better-sqlite3` THE SYSTEM SHALL contain the rows present in the source database at backup time.
- [ ] WHEN more than `BACKUP_RETENTION` backup files exist THE SYSTEM SHALL delete the oldest ones until exactly `BACKUP_RETENTION` remain, and SHALL never delete files that do not match `nonna-YYYY-MM-DD.db`.
- [ ] WHEN `runManualBackup` runs on a day that already has a backup THE SYSTEM SHALL overwrite that day's file with the current data.

**Verify**
```bash
pnpm test tests/unit/backup.test.ts              # expect: exit 0, 0 failed
pnpm typecheck                                   # expect: exit 0
pnpm lint                                        # expect: exit 0
pnpm build                                       # expect: exit 0
rm -f .tmp/smoke/smoke.txt
pnpm smoke                                       # expect: exit 0 — el arranque sigue sano
grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt   # expect: exit 0
```

**Checkpoint**
```bash
git add -- .
git commit -m "E2-T6 nonna paso 12: copias de seguridad diarias" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-12-backup
```

---

#### Step 13 — Esquema de nube, RLS y mapeo

**Do**
SQL literal completo en `epics/03-nube-y-entrega.md`, tarea E3-T1.
- `supabase/migrations/0001_nonna_init.sql` — `allowed_identities`, `nonna_role()`, tablas `cash_sessions`, `comandas`, `comanda_lines`, `retiros`, `device_status`, RLS + políticas (select owner/device, insert/update device), `revoke all … from anon`, vistas `report_daily_payments`, `report_daily_items`, `report_daily_retiros` con `security_invoker = true`, hook `hook_before_user_created` con sus `grant`/`revoke`.
- `src/shared/cloud.ts` — `CLOUD_TABLES = ["cash_sessions", "comandas", "comanda_lines", "retiros"] as const` (en orden de subida), tipos `CloudCashSession`, `CloudComanda`, `CloudComandaLine`, `CloudRetiro`, `CloudDeviceStatus` con nombres snake_case idénticos a SQLite, y `toCloudRow(entity, row)` que convierte la fila camelCase de drizzle a esas columnas (sin `synced_at`, que pone Postgres).
- `tests/unit/cloud-sql.test.ts` — análisis **estático** del texto SQL (lee el archivo con `readFileSync`); no ejecuta Postgres. El comportamiento real de RLS y del hook se verifica en §20.1.

**Done when**
- [ ] WHEN `pnpm test tests/unit/cloud-sql.test.ts` statically parses `supabase/migrations/0001_nonna_init.sql` THE SYSTEM SHALL find a `create table public.<name>` for every table in `CLOUD_TABLES` plus `device_status` and `allowed_identities`, each with `enable row level security`.
- [ ] WHEN the same test maps one sample local row per entity through `toCloudRow` THE SYSTEM SHALL find every resulting column name declared in that table's `create table` block.
- [ ] WHEN the SQL text is scanned THE SYSTEM SHALL find no `grant` to `anon`, no `delete` policy, a `select` policy per table checking `public.nonna_role() in ('owner', 'device')`, and `insert` and `update` policies checking `public.nonna_role() = 'device'`.
- [ ] WHEN the SQL text is scanned THE SYSTEM SHALL find `public.hook_before_user_created(event jsonb)` returning a `jsonb` error with `http_code` 403 for emails not in `allowed_identities`, `grant execute` on it to `supabase_auth_admin` and `revoke execute` from `authenticated, anon, public`.
- [ ] WHEN the SQL text is scanned THE SYSTEM SHALL find the views `report_daily_payments`, `report_daily_items` and `report_daily_retiros`, each declared `with (security_invoker = true)`, and every view reading `comandas` filtering `voided_at is null`.

**Verify**
```bash
pnpm test tests/unit/cloud-sql.test.ts           # expect: exit 0, 0 failed
pnpm typecheck                                   # expect: exit 0
pnpm lint                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -- .
git commit -m "E3-T1 nonna paso 13: esquema de nube, RLS y mapeo" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-13-cloud-schema
```

---

#### Step 14 — Motor de sincronización con outbox

**Do**
- `src/main/services/sync.ts` —
  - `enqueue(tx, entity, row)`: inserta en `outbox` `{ entity, entity_id: row.id, payload: JSON.stringify(toCloudRow(entity, row)), created_at }`.
  - `backoffMs(attempts) = Math.min(30_000 * 2 ** (attempts - 1), 1_800_000)`.
  - `type SyncTransport = { upsert(table: string, rows: object[], conflictKey: string): Promise<void> }` y `createRestTransport({ url, anonKey, email, password, fetchImpl = fetch })` según §5 (token cacheado, 401 → token nuevo y un reintento; error `SyncHttpError` con `status`). Nunca usa ni acepta `service_role`.
  - `flushOnce({ db, transport, now, deviceId, appVersion })`: toma las filas de `outbox` con `next_attempt_at` nulo o ≤ `now` (máx. 500, por `id`), colapsa por (`entity`, `entity_id`) quedándose con el payload de mayor `id`, sube por entidad en el orden de `CLOUD_TABLES`; si todo sale bien borra esas filas, hace upsert de `device_status` (`conflictKey` `device_id`, `pending_count` restante) y guarda `sync.lastSuccessAt`; si falla, incrementa `attempts`, guarda `last_error` y `next_attempt_at = now + backoffMs(attempts)` en todas las filas tomadas, guarda `sync.lastError`, y devuelve sin lanzar. `getSyncStatus(db)`.
- `src/main/services/cash.ts` — `openSession`, `closeSession` → `enqueue("cash_sessions", …)`; `createRetiro` → `enqueue("retiros", …)`, dentro de sus transacciones.
- `src/main/services/comandas.ts` — `createComanda` → comanda + cada línea; `voidComanda` → comanda; dentro de sus transacciones.
- `tests/helpers/fake-supabase.ts` — `startFakeSupabase({ anonKey, email, password })` → `{ url, rows(table), requests, failNext(count, status), close() }`; servidor `node:http` en `127.0.0.1` puerto 0: `POST /auth/v1/token?grant_type=password` (valida `apikey` y credenciales, responde `{ access_token: "fake-token", token_type: "bearer", expires_in: 3600, refresh_token: "fake-refresh" }`), `POST /rest/v1/<tabla>?on_conflict=<clave>` (exige `Authorization: Bearer fake-token` y `Prefer` con `resolution=merge-duplicates`, guarda por clave, responde 201 sin cuerpo).
- `tests/unit/sync.test.ts`.

**Done when**
- [ ] WHEN a comanda is created, a retiro registered, a session closed or a comanda voided THE SYSTEM SHALL insert the corresponding `outbox` rows in the same transaction as the change.
- [ ] WHEN `flushOnce` runs against the local fake Supabase server with valid device credentials THE SYSTEM SHALL upsert every pending row with `on_conflict=id` and `Prefer: resolution=merge-duplicates,return=minimal`, empty the outbox, and write `sync.lastSuccessAt`.
- [ ] WHEN the same rows are flushed twice THE SYSTEM SHALL leave the fake server holding one row per `id` with the latest payload.
- [ ] WHEN the fake server answers 503 THE SYSTEM SHALL keep every outbox row, increment `attempts`, store `last_error`, and set `next_attempt_at` to `now + backoffMs(attempts)`.
- [ ] WHEN rows for several entities are pending THE SYSTEM SHALL send `cash_sessions` before `comandas`, `comandas` before `comanda_lines`, and `comanda_lines` before `retiros`.
- [ ] WHEN the fake server answers 401 to an upsert THE SYSTEM SHALL request a new token once and retry, and no request SHALL carry the text `service_role`.

**Verify**
```bash
pnpm test tests/unit/sync.test.ts                # expect: exit 0, 0 failed
pnpm test tests/unit/cash.test.ts                # expect: exit 0 — servicios editados siguen verdes
pnpm test tests/unit/comandas.test.ts            # expect: exit 0
pnpm typecheck                                   # expect: exit 0
pnpm lint                                        # expect: exit 0
pnpm build                                       # expect: exit 0
```

**Checkpoint**
```bash
git add -- .
git commit -m "E3-T2 nonna paso 14: motor de sincronizacion con outbox" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-14-sync-engine
```

---

#### Step 15 — Ajustes: nube, sincronización y copias

**Do**
- `src/shared/ipc.ts` — `CloudConfigInput`, `CloudConfigView`, `SyncStatus` y canales `cloud:getConfig`, `cloud:setConfig`, `sync:status`, `sync:run`.
- `src/main/ipc.ts` —
  - Cifrado: un adaptador `SecretBox { encrypt(text): Promise<Buffer>; decrypt(bytes): Promise<string> }` sobre la **API asíncrona** de `safeStorage` de Electron 45 (las funciones síncronas `encryptString`/`decryptString` están deprecadas y no se usan). Los nombres exactos de los métodos asíncronos se leen de `node_modules/electron/electron.d.ts` (`grep -n "Async" node_modules/electron/electron.d.ts`, sección `SafeStorage`). Si `safeStorage.isEncryptionAvailable()` es `false`, `cloud:setConfig` devuelve `SECURE_STORAGE_UNAVAILABLE`.
  - `cloud:setConfig`: zod — `url` `https://…`, o `http://127.0.0.1:<puerto>` / `http://localhost:<puerto>` (solo para pruebas); `anonKey` 1..2000; `email` válido; `password` 1..200. Guarda `cloud.url`, `cloud.anonKey`, `cloud.email` en texto y `cloud.passwordEnc` en base64; dispara un `flushOnce`. `cloud:getConfig` nunca devuelve la contraseña ni la clave.
  - Bucle: si está configurado y `net.isOnline()`, `flushOnce` cada 60 s y 2 s después de cada `comanda:create`, `comanda:void`, `session:open`, `session:close`, `retiro:create`. Nunca dos `flushOnce` a la vez. `device.id` se crea (UUID) la primera vez.
- `src/renderer/src/screens/SettingsScreen.tsx` — sección `Nube`: campos `URL del proyecto`, `Clave pública`, `Email de la cuenta del equipo`, `Contraseña de la cuenta del equipo`, botón `Guardar`; estado (`Pendientes: N`, último error) y `Sincronizar ahora`. Sección `Copias de seguridad`: carpeta, última copia, `Copiar ahora`, `Abrir carpeta`. Sección `Apariencia` con el mismo botón de tema.
- `src/renderer/src/App.tsx` — en el encabezado `Última sincronización: dd/mm/aaaa hh:mm` o `Última sincronización: nunca` (de `sync:status`, refrescado cada 30 s); monta SettingsScreen.
- `tests/e2e/desktop.settings.spec.ts` — arranca `startFakeSupabase` de `../helpers/fake-supabase.ts` en el proceso de la prueba; tras cerrar la app abre `nonna.db` de la carpeta de datos con better-sqlite3 para revisar `settings`.

**Done when**
- [ ] WHEN the user saves URL, clave pública, email and contraseña of the device account in Ajustes THE SYSTEM SHALL store the password only as `safeStorage`-encrypted bytes, so no `settings` value in the database file equals the plaintext password.
- [ ] WHEN a comanda exists and the user presses `Sincronizar ahora` with the URL pointing at the local fake Supabase server THE SYSTEM SHALL deliver the comanda and its lines to the fake server and show `Última sincronización` with today's date in the header.
- [ ] WHEN the fake server is stopped and the user sells THE SYSTEM SHALL save the comanda locally, show `Pendientes:` with a count above 0 in Ajustes, and show no error on Vender.
- [ ] WHEN the user presses `Copiar ahora` under `Copias de seguridad` THE SYSTEM SHALL create today's `nonna-YYYY-MM-DD.db` inside `<data dir>/backups`.
- [ ] WHEN cloud sync was never configured THE SYSTEM SHALL show `Última sincronización: nunca` in the header.

**Verify**
```bash
pnpm typecheck                                        # expect: exit 0
pnpm lint                                             # expect: exit 0
pnpm build                                            # expect: exit 0
pnpm test:e2e tests/e2e/desktop.settings.spec.ts      # expect: exit 0, 0 failed
```

**Checkpoint**
```bash
git add -- .
git commit -m "E3-T3 nonna paso 15: ajustes, nube, sincronizacion y copias" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-15-settings-ui
```

---

#### Step 16 — Datos y acceso del tablero web

**Do**
- `web/src/env.d.ts` — `declare const __NONNA_MOCK__: boolean;`.
- `web/src/data.ts` — `type DashboardSource = { dailyPayments(from, to): Promise<DailyPaymentRow[]>; dailyItems(from, to): Promise<DailyItemRow[]>; dailyRetiros(from, to): Promise<DailyRetiroRow[]>; closings(from, to): Promise<CashSession[]>; comandas(date): Promise<Comanda[]>; deviceStatus(): Promise<{ lastSyncAt: string | null }> }`; `fetchAll(fetchPage: (from: number, to: number) => Promise<{ data: T[] | null; error: { message: string } | null }>)` pagina de a 1000 hasta recibir menos de 1000; `createSupabaseSource(client)` lee las vistas `report_daily_*`, `cash_sessions` (cerradas, por `business_date`), `comandas` con `comanda_lines(*)` y `device_status` (máx. `last_sync_at`), convirtiendo snake_case a los tipos compartidos; `loadReport(source, period, key)` → `buildReport` de `src/shared/reports.ts`; `isStale(lastSyncAt, now)` → `true` si es `null` o tiene más de 24 h.
- `web/src/auth.ts` — `createSupabase(url, anonKey)` (`persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: true`, `flowType: "pkce"`); `signInWithGoogle(client)` (`redirectTo: window.location.origin`); `signOut(client)`; `resolveAccess(client: { getSession(): Promise<boolean>; role(): Promise<string | null> })` → `"signed-out" | "owner" | "denied"` (el adaptador real usa `auth.getSession()` y `rpc("nonna_role")`).
- `web/src/mock.ts` — `MOCK_MARKER = "nonna-mock-session"`; `createMockSource(now)`: comandas de hoy (`businessDateOf(now)`) en los tres medios, una anulada con el ítem "Plato anulado de prueba", líneas con y sin guarnición, un retiro y un cierre; calcula sus filas diarias excluyendo anuladas, igual que las vistas; `mockState(search)` interpreta `?estado=sin-sesion`, `?estado=sin-acceso`, `?estado=desactualizado` (última sync hace 3 días) y por defecto `owner` con última sync = ahora.
- `tests/unit/web-data.test.ts`.

**Done when**
- [ ] WHEN `loadReport` runs over the mock source for today THE SYSTEM SHALL return a report whose `totalCents` equals the sum of `byPayment` totals and the sum of `items` totals, built with the same `buildReport` the desktop uses.
- [ ] WHEN the mock source includes the voided comanda with item "Plato anulado de prueba" THE SYSTEM SHALL leave that item out of the report items.
- [ ] WHEN `fetchAll` reads a fake paged source holding more rows than one 1000-row page THE SYSTEM SHALL return every row exactly once.
- [ ] WHEN `resolveAccess` gets no session, a session whose role is `owner`, or one whose role is anything else THE SYSTEM SHALL return `signed-out`, `owner` or `denied` respectively.
- [ ] WHEN `isStale` receives a last sync older than 24 hours or `null` THE SYSTEM SHALL return `true`, and `false` for one 1 hour old.

**Verify**
```bash
pnpm test tests/unit/web-data.test.ts            # expect: exit 0, 0 failed
pnpm typecheck                                   # expect: exit 0
pnpm lint                                        # expect: exit 0
```

**Checkpoint**
```bash
git add -- .
git commit -m "E3-T4 nonna paso 16: datos y acceso del tablero web" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-16-web-data
```

---

#### Step 17 — Interfaz del tablero web

**Do**
- `web/src/main.tsx` — importa `./styles.css`; aplica `dark` si `prefers-color-scheme: dark`; si `__NONNA_MOCK__`, importa dinámicamente `./mock.ts` (así la compilación normal no lo incluye); si no, lee `import.meta.env.VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` y, si faltan, muestra `Falta configurar la conexión`; monta `<App source=… access=… />`.
- `web/src/App.tsx` — `signed-out`: solo el botón `Entrar con Google`. `denied`: `Esta cuenta no tiene acceso` + `Salir`. `owner`: encabezado `Ventas` (h1), `Última sincronización: dd/mm/aaaa hh:mm` (o `nunca`) y, si `isStale`, `Los datos pueden estar desactualizados` (warning); pestañas `Día`/`Mes`/`Año` con selector; tarjetas Total, `Efectivo`, `Transferencia`, `Tarjeta`, `Retiros`; tabla de ítems; `Cierres de caja`; `Comandas` (solo Día) con número, hora, medio, total e insignia `Anulada`; botones `Actualizar` y `Salir`. Una columna en el celular, sin scroll horizontal; solo lectura.
- `tests/e2e/web.dashboard.spec.ts`.

**Done when**
- [ ] WHEN the mock build is served and `/` is opened at 390×844 THE SYSTEM SHALL show the heading `Ventas`, the day total, the three payment methods, `Retiros`, `Cierres de caja` and `Comandas`, with `scrollWidth` not greater than `clientWidth`.
- [ ] WHEN the user switches to `Mes` and to `Año` THE SYSTEM SHALL show the total for that period.
- [ ] WHEN `/?estado=sin-sesion` is opened THE SYSTEM SHALL show the button `Entrar con Google` and no sales data, and WHEN `/?estado=sin-acceso` is opened THE SYSTEM SHALL show `Esta cuenta no tiene acceso`.
- [ ] WHEN `/?estado=desactualizado` is opened THE SYSTEM SHALL show the warning `Los datos pueden estar desactualizados` next to `Última sincronización`.
- [ ] WHEN `pnpm web:build` runs THE SYSTEM SHALL write `dist-web/index.html` and the output SHALL not contain the mock marker `nonna-mock-session`.

**Verify**
```bash
pnpm typecheck                                             # expect: exit 0
pnpm lint                                                  # expect: exit 0
pnpm test:e2e:web tests/e2e/web.dashboard.spec.ts          # expect: exit 0, 0 failed
pnpm web:build                                             # expect: exit 0
test -f dist-web/index.html                                # expect: exit 0
status=0; grep -rq "nonna-mock-session" dist-web || status=$?; test "$status" -eq 1
                                                           # expect: exit 0 — 1 = sin marcador mock · 2 = error de grep, y eso falla
```

**Checkpoint**
```bash
git add -- .
git commit -m "E3-T5 nonna paso 17: interfaz del tablero web" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-17-web-ui
```

---

#### Step 18 — Instalador y guías

**Do**
- `docs/instalacion.md` — guía en castellano para el instalador/dueño con exactamente estas secciones `##`: `## Instalar` (copiar `release/nonna-setup-1.0.0.exe` a la PC, doble clic; instala por usuario en `%LOCALAPPDATA%\Programs`, sin admin), `## Aviso de SmartScreen` ("Windows protegió su PC" → `Más información` → `Ejecutar de todas formas`; esperado por no estar firmado), `## Configurar la nube` (Ajustes → Nube con los datos de la cuenta técnica; probar `Sincronizar ahora`), `## Copias de seguridad` (dónde están: `%APPDATA%\Nonna\backups`; copiar una a un pendrive cada semana), `## Reinstalar una versión nueva` (cerrar Nonna, ejecutar el instalador nuevo encima; los datos en `%APPDATA%\Nonna` se conservan).
- `docs/puesta-en-marcha.md` — la checklist manual de §20.1 (cuentas, SQL, OAuth, cuenta técnica, Cloudflare, términos de uso, wifi de la PC) en formato operativo, con casillas.
- Generar el instalador con `pnpm dist` (no ejecutarlo en la máquina de build: instalarlo es un paso manual de §20.1 en la PC del local).

**Done when**
- [ ] WHEN `pnpm dist` runs THE SYSTEM SHALL exit 0 and write `release/nonna-setup-1.0.0.exe`.
- [ ] WHEN `./release/win-unpacked/Nonna.exe --smoke` runs after `pnpm dist` THE SYSTEM SHALL exit 0 and write `db=ok` and `ui=ok` on the `NONNA_SMOKE_OK` line of `.tmp/smoke/smoke.txt`.
- [ ] WHEN `pnpm test` and `pnpm test:e2e` run on the final tree THE SYSTEM SHALL exit 0 with 0 failed tests.
- [ ] WHEN `docs/instalacion.md` is scanned THE SYSTEM SHALL contain the lines `## Instalar`, `## Aviso de SmartScreen`, `## Configurar la nube`, `## Copias de seguridad` and `## Reinstalar una versión nueva`.

**Verify**
```bash
pnpm dist                                                  # expect: exit 0
test -f release/nonna-setup-1.0.0.exe                      # expect: exit 0
rm -f .tmp/smoke/smoke.txt
./release/win-unpacked/Nonna.exe --smoke                   # expect: exit 0
grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt     # expect: exit 0
pnpm test                                                  # expect: exit 0, 0 failed
pnpm test:e2e                                              # expect: exit 0, 0 failed (pnpm dist ya compiló out/)
grep -qx "## Instalar" docs/instalacion.md                 # expect: exit 0
grep -qx "## Aviso de SmartScreen" docs/instalacion.md     # expect: exit 0
grep -qx "## Configurar la nube" docs/instalacion.md       # expect: exit 0
grep -qx "## Copias de seguridad" docs/instalacion.md      # expect: exit 0
grep -qx "## Reinstalar una versión nueva" docs/instalacion.md   # expect: exit 0
```

**Checkpoint**
```bash
git add -- .
git commit -m "E3-T6 nonna paso 18: instalador y guias" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- .
git tag nonna-18-installer
```

---

### 9.1 Paridad y migración

NOT APPLICABLE — greenfield build, no system is being replaced.

---

## 10. Configuración del entorno

### Prerrequisitos
| Herramienta | Versión | Comprobar |
|---|---|---|
| Windows 10/11 x64 con Git Bash | Git for Windows | `git --version` |
| Node.js | ≥ 24 (la máquina de build tiene 26.8.1; Electron trae 24.23.0) | `node -v` |
| pnpm | cualquier 12.x instalado; respeta `"packageManager": "pnpm@12.26.0"` y usa esa versión | `pnpm -v` |
| Internet en la máquina de build | para `pnpm install`, el binario de Electron, Chromium de Playwright y herramientas de electron-builder | — |

No se usa corepack (no está instalado) ni Docker.

### Cuentas a crear primero
**Ninguna para construir.** Las 18 etapas corren sin cuentas ni secretos. Para la puesta en marcha
(checklist §20.1, después del build): Supabase (https://supabase.com/dashboard), Google Cloud Console
para el cliente OAuth (https://console.cloud.google.com/apis/credentials) y Cloudflare
(https://dash.cloudflare.com/sign-up).

### Variables de entorno
| Variable | Propósito | De dónde sale | Requerida desde el paso | ¿Secreta? |
|---|---|---|---|---|
| `NONNA_DATA_DIR` | Carpeta de datos alternativa de la app (base, copias, `userData`) | la ponen `tests/e2e/fixtures.ts`; vacía en uso normal | ninguno — opcional siempre | no |
| `ELECTRON_RENDERER_URL` | URL del servidor de Vite en `pnpm dev` | la define electron-vite automáticamente | ninguno — opcional | no |
| `TZ` | Zona horaria fija de las pruebas unitarias | `tests/setup.ts` la fija en `America/Argentina/Buenos_Aires` | ninguno — la fija el setup | no |
| `VITE_SUPABASE_URL` | URL del proyecto Supabase para el tablero web | Supabase › Project Settings › API | ninguno — solo `pnpm deploy:web` (§20.1) | no |
| `VITE_SUPABASE_ANON_KEY` | Clave pública (anon/publishable) para el tablero web | Supabase › Project Settings › API | ninguno — solo `pnpm deploy:web` (§20.1) | no (pública por diseño; protege RLS) |

`.env.example` se commitea con las claves vacías; `.env` y `.env.*` se ignoran. Ninguna variable se
valida al arrancar: la app de escritorio no lee secretos de entorno (la nube se configura en Ajustes) y
la web muestra `Falta configurar la conexión` si faltan las suyas. Cargador: Vite lee `.env` de la raíz
para la web (`envDir`); ninguna otra herramienta del proyecto lee variables de entorno (drizzle-kit solo
genera SQL; la sincronización usa la configuración guardada en SQLite).

### Archivos que deben commitearse
| Archivo | Por qué | Excepción en el ignore |
|---|---|---|
| `.env.example` | documenta las variables | `!.env.example` después de `.env.*` (ya en `.gitignore` emitido) |
| `pnpm-lock.yaml` | instalaciones reproducibles (`--frozen-lockfile`) | — no lo cubre ningún patrón |
| `.workspace-applied` | evita recopiar el workspace sobre archivos ya modificados | — no lo cubre ningún patrón |
| `drizzle/**` | migraciones que la app aplica | — no lo cubre ningún patrón |
| `supabase/migrations/0001_nonna_init.sql` | esquema de nube | — no lo cubre ningún patrón |
| `.claude/settings.json`, `.claude/rules/*.md`, `.claude/skills/**` | configuración del agente | — solo se ignora `.claude/settings.local.json` |
| todos los archivos de §19.6 | configs que los gates necesitan | — ninguno coincide con un patrón |

### Bootstrap
```bash
# Desde nonna/ (raíz del proyecto), en Git Bash. Ejecutable dos veces seguidas: la segunda no cambia nada y sale 0.
# El orden importa: copia del workspace (trae .gitignore + .gitattributes + configs) → install → formato
#   → binarios → primer commit y tag. El .gitignore y el .gitattributes existen ANTES del primer commit.
set -e
git rev-parse --is-inside-work-tree >/dev/null      # expect: exit 0 — nonna/ vive dentro del repo padre; NO se hace git init
test -e .workspace-applied || { cp -R blueprints/nonna/workspace/. ./ && touch .workspace-applied; }
                                                    # marcador: copia una sola vez; nunca pisa package.json, pnpm-lock.yaml ni configs
                                                    # que un paso haya editado; sale 0 en la segunda corrida (test -e da 0)
node -v                                             # expect: v24 o superior
pnpm -v                                             # expect: 12.x
pnpm install                                        # crea pnpm-lock.yaml la primera vez; luego es un no-op
pnpm exec biome check --write .                     # reconcilia el formato de los archivos emitidos con biome.json; idempotente
pnpm exec playwright install chromium               # navegador para las pruebas e2e web
pnpm exec install-electron                          # predescarga el binario de Electron (si no, baja en la primera ejecución)
git rev-parse -q --verify refs/tags/nonna-00-bootstrap >/dev/null || { git add -- . && git commit -m "nonna: bootstrap" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" -- . && git tag nonna-00-bootstrap; }
                                                    # primer commit solo de nonna/ (pathspec), una sola vez; sale 0 si el tag ya existe
```

Archivos que la copia nunca vuelve a pisar: todo lo copiado la primera vez, en particular
`package.json`, `pnpm-lock.yaml`, `tsconfig.json` y `biome.json`. Para recuperar un archivo del
workspace a propósito, copiarlo individualmente.

---

## 11. Dependencias

Única tabla de versiones del blueprint. Fuente: informe de `stack-researcher` de esta sesión,
verificado el 2026-12-05 contra `https://registry.npmjs.org/-/package/<paquete>/dist-tags` (y las
fuentes indicadas). Todas se instalan con `pnpm install` en §10 Bootstrap desde
`workspace/package.json`, que lleva estos valores exactos.

### Runtime (en `dependencies`, empaquetadas por electron-builder)
| Paquete | Versión | Fuente | Verificado | Instalado por | Propósito |
|---|---|---|---|---|---|
| better-sqlite3 | 13.2.0 | https://registry.npmjs.org/-/package/better-sqlite3/dist-tags · https://github.com/WiseLibs/better-sqlite3/releases | 2026-12-05 | §10 Bootstrap — `pnpm install` | SQLite síncrono. Desde v13 usa N-API y trae `prebuilds/win32-x64.node`, sin script de instalación: no se espera recompilar para Electron (se prueba en el paso 2 con el smoke empaquetado) |
| drizzle-orm | 0.45.4 | https://registry.npmjs.org/-/package/drizzle-orm/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | esquema tipado y consultas; nunca la rc 1.x |
| zod | 4.6.7 | https://registry.npmjs.org/-/package/zod/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | validación de entradas IPC |

### Desarrollo
| Paquete | Versión | Fuente | Verificado | Instalado por | Propósito |
|---|---|---|---|---|---|
| electron | 45.6.1 | https://releases.electronjs.org/releases.json · https://www.electronjs.org/docs/latest/breaking-changes | 2026-12-05 | §10 Bootstrap — `pnpm install` + `pnpm exec install-electron` | shell; trae Node 24.23.0. Sin postinstall: el binario baja con `install-electron` o en la primera ejecución. Preload con sandbox sin `Buffer`; `safeStorage` síncrono deprecado |
| electron-vite | 6.0.0 | https://registry.npmjs.org/-/package/electron-vite/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | build de main/preload/renderer (peer vite ^8) |
| electron-builder | 26.18.0 | https://registry.npmjs.org/-/package/electron-builder/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | instalador NSIS (oneClick, por usuario). `npmRebuild: false` y `asarUnpack **/*.node`: precauciones no verificadas |
| typescript | ~6.0.3 | https://registry.npmjs.org/-/package/typescript/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | tipos (línea 6.x; no 7) |
| @types/node | 24.19.4 | https://registry.npmjs.org/-/package/@types/node/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | tipos de Node 24 |
| react / react-dom | 19.3.1 | https://registry.npmjs.org/-/package/react/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | UI (empaquetada por Vite) |
| @types/react | 19.3.3 | https://registry.npmjs.org/-/package/@types/react/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | tipos |
| @types/react-dom | 19.3.0 | https://registry.npmjs.org/-/package/@types/react-dom/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | tipos |
| vite | 8.4.1 | https://registry.npmjs.org/-/package/vite/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | bundler (renderer y web) |
| @vitejs/plugin-react | 6.3.1 | https://registry.npmjs.org/-/package/@vitejs/plugin-react/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | JSX / refresh |
| tailwindcss | 4.3.5 | https://registry.npmjs.org/-/package/tailwindcss/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | estilos |
| @tailwindcss/vite | 4.3.5 | https://registry.npmjs.org/-/package/@tailwindcss/vite/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | integración Vite |
| @types/better-sqlite3 | 9.6.0 | https://registry.npmjs.org/-/package/@types/better-sqlite3/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | tipos |
| drizzle-kit | 0.31.11 | https://registry.npmjs.org/-/package/drizzle-kit/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | `pnpm db:generate` |
| @supabase/supabase-js | 2.120.0 | https://registry.npmjs.org/-/package/@supabase/supabase-js/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | auth Google y lecturas del tablero web (empaquetado por Vite; el escritorio no lo usa) |
| vitest | 5.1.2 | https://registry.npmjs.org/-/package/vitest/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | pruebas unitarias |
| @playwright/test | 1.65.2 | https://registry.npmjs.org/-/package/@playwright/test/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` + `pnpm exec playwright install chromium` | e2e; soporte de Electron experimental; no desactivar el fuse `EnableNodeCliInspectArguments` |
| @biomejs/biome | 2.6.10 | https://registry.npmjs.org/-/package/@biomejs/biome/dist-tags | 2026-12-05 | §10 Bootstrap — `pnpm install` | lint + formato |
| wrangler | 4.171.0 | https://registry.npmjs.org/-/package/wrangler/dist-tags · https://developers.cloudflare.com/workers/static-assets/ | 2026-12-05 | §10 Bootstrap — `pnpm install` | publicar el tablero (solo en §20.1) |

### Runtimes y herramientas (no las instala un paso)
| Herramienta | Versión | Fuente | Verificado | Instalado por | Propósito |
|---|---|---|---|---|---|
| Node.js | línea 24 (`engines >=24`; Electron trae 24.23.0) | https://releases.electronjs.org/releases.json | 2026-12-05 | prerrequisito §10 | runtime de herramientas |
| pnpm | 12.26.0 (`packageManager`) | https://registry.npmjs.org/-/package/pnpm/dist-tags | 2026-12-05 | prerrequisito §10 (pnpm se autoselecciona por `packageManager`) | gestor de paquetes |

Servicios alojados sin versión: Supabase (plan gratuito, https://supabase.com/pricing) y Cloudflare
Workers static assets (https://developers.cloudflare.com/workers/static-assets/).

### Deliberadamente no usados
| Rechazado | En su lugar | Por qué |
|---|---|---|
| corepack | `packageManager` + pnpm instalado | no está instalado en la máquina de build |
| supabase CLI / `supabase start` | SQL aplicado a mano en el SQL Editor | requiere Docker y cuenta; el build debe correr sin ambos |
| @supabase/supabase-js en el escritorio | `fetch` contra GoTrue/PostgREST | el transporte se prueba con un servidor falso local, sin dependencias |
| service_role key | cuenta técnica `device` + RLS | una clave maestra en una PC de mostrador es una filtración esperando ocurrir |
| electron-updater | reinstalación manual | autoactualización fuera de alcance |
| jsdom / happy-dom / @testing-library | Playwright contra la app real | no verificados en esta sesión; Playwright ya cubre la UI |
| @axe-core/playwright | aserciones por rol y tamaño en Playwright + pasada manual (§15) | no verificado en esta sesión |
| react-router / zustand / tanstack-query | estado en `App.tsx` y `useState` | seis pantallas, datos locales instantáneos |
| shadcn/ui, Radix | componentes propios | estética de botones grandes de mostrador |
| @fontsource / fuentes web | Segoe UI del sistema | cero descargas y cero red |
| Prisma | Drizzle | motor binario extra en el instalador |
| tsx | sin scripts sueltos (todo corre en Vitest o en la app) | no hace falta un runner de scripts |

---

## 12. Estrategia de despliegue

### Hosting
- **Escritorio:** `pnpm dist` produce `release/nonna-setup-1.0.0.exe` (NSIS x64, un clic, por usuario, sin firma). Se lleva a la PC del local en un pendrive o por descarga y se instala a mano. Datos en `%APPDATA%\Nonna` (`nonna.db`, `backups/`).
- **Web:** Cloudflare Workers con *static assets*, plan gratuito. `wrangler.jsonc`: `name` `nonna-ventas`, `assets.directory` `./dist-web`, `not_found_handling` `single-page-application`. Build: `vite build --config vite.web.config.ts` (lee `.env`), publicar: `pnpm deploy:web` (corre build + `wrangler deploy`). URL: `https://nonna-ventas.<subdominio>.workers.dev`.
- **Base en la nube:** Supabase, plan gratuito, región São Paulo (`sa-east-1`, la más cercana a Argentina).

### Entornos
| Entorno | Rama | URL | Base | Modo terceros |
|---|---|---|---|---|
| Local (build) | `master` del repo padre | — | SQLite en `.tmp/` o carpeta temporal de prueba; nube = servidor falso | sin cuentas |
| Producción | `master` | `nonna-ventas.<subdominio>.workers.dev` + PC del local | SQLite en la PC + Supabase | cuentas reales |

No hay entorno de preview: un solo cliente, un solo proyecto gratuito.

### CI/CD
NOT APPLICABLE como pipeline alojado: el build y la publicación son manuales desde la máquina del
desarrollador (Windows), porque el instalador se construye en Windows y no hay presupuesto para
runners. El gate es el mismo de §20.1, ejecutado a mano antes de cada versión.

### Versionado y vuelta atrás
- Nueva versión de escritorio: subir `version` en `package.json`, correr §20.1, `pnpm dist`, instalar encima. Vuelta atrás: reinstalar el instalador anterior (guardar cada `nonna-setup-X.Y.Z.exe`). Las migraciones locales son solo hacia adelante: una versión vieja con una base más nueva puede no abrir, por eso cada versión solo agrega columnas con default.
- Web: `wrangler deploy` reemplaza la versión; vuelta atrás con `wrangler rollback` o republicando el commit anterior (minutos).
- SQL de nube: aplicar el archivo nuevo antes de instalar la versión de escritorio que lo usa.

### Dominio, DNS, TLS
Subdominio `workers.dev` con TLS de Cloudflare. Sin dominio propio en v1. En Supabase › Auth › URL
Configuration: `Site URL` = la URL de workers.dev y la misma en `Redirect URLs`.

---

## 13. Estrategia de pruebas

| Capa | Framework | Qué cubre | Dónde | Corre |
|---|---|---|---|---|
| Unitaria / integración local | Vitest (node) | servicios contra SQLite en memoria o archivo temporal, dinero, fechas, informes, copias, SQL de nube (estático), sincronización contra servidor falso, datos web | `tests/unit/` | cada paso |
| E2E escritorio | Playwright `_electron` | flujos reales sobre la app compilada con carpeta de datos temporal | `tests/e2e/desktop.*.spec.ts` | pasos de UI y §20.1 |
| E2E web | Playwright Chromium 390×844 | tablero compilado en modo mock | `tests/e2e/web.*.spec.ts` | paso 17 y §20.1 |
| Smoke empaquetado | `Nonna.exe --smoke` | módulo nativo, migraciones y rutas en la app empaquetada | §9 pasos 1, 2, 18 | esos pasos y §20.1 |

### Flujos críticos E2E
1. Abrir caja → vender plato con guarnición en efectivo → ver el total en Caja (`desktop.sell.spec.ts`).
2. Retiro y cierre con diferencia (`desktop.cash.spec.ts`).
3. Anular una comanda y verla excluida de la caja (`desktop.history.spec.ts`).
4. Configurar nube → vender → sincronizar → ver "Última sincronización"; servidor caído → la venta queda pendiente (`desktop.settings.spec.ts`).
5. Tablero web en el celular con los tres estados de acceso (`web.dashboard.spec.ts`).

### Datos de prueba
Cada prueba unitaria abre `openDatabase(":memory:", "drizzle")` nueva; las de copias usan
`mkdtempSync`. Cada prueba e2e de escritorio usa su propia carpeta temporal (`NONNA_DATA_DIR`) creada y
borrada por `tests/e2e/fixtures.ts`, y prepara sus datos con `invoke(...)`. Ninguna prueba depende de
otra ni del orden. Ningún servicio real: la nube es `tests/helpers/fake-supabase.ts` (paso 14); la web
usa `web/src/mock.ts`. No hay servicios que provisionar (§19.6).

### Qué deliberadamente no se prueba en el build
- RLS y el hook contra un Postgres real: requieren el proyecto Supabase (o Docker, que no se usa). El SQL se valida estáticamente en el paso 13 y en vivo en §20.1.
- Google OAuth real y `wrangler deploy`: cuentas externas → §20.1.
- `safeStorage` contra otro usuario de Windows / otra PC: el cifrado DPAPI se valida solo en la misma cuenta.
- El instalador NSIS ejecutado en una PC limpia y el aviso de SmartScreen: §20.1.

---

## 14. Seguridad y secretos

| Tema | Control | Dónde |
|---|---|---|
| Almacenamiento de secretos | contraseña de la cuenta técnica cifrada con `safeStorage` (DPAPI) y guardada en base64; URL y clave pública en texto (no son secretas) | `src/main/ipc.ts`, tabla `settings` |
| Rotación | cambiar la contraseña de la cuenta técnica en Supabase y volver a cargarla en Ajustes, cuando el equipo cambie de manos | checklist §20.1 |
| Validación de entrada | zod en cada servicio; el preload solo deja pasar canales conocidos | `src/main/services/*`, `src/preload/index.ts` |
| Codificación de salida / XSS | React escapa todo; nunca `dangerouslySetInnerHTML`; CSP `script-src 'self'` en el renderer | `src/renderer/index.html` |
| Inyección SQL | Drizzle con parámetros; el único SQL a mano en main usa `sql` con plantillas parametrizadas | `src/main/services/*` |
| AuthN / AuthZ | §8: RLS por `nonna_role()`, hook de alta, sin `service_role` | `supabase/migrations/0001_nonna_init.sql` |
| CSRF | NOT APPLICABLE — la web usa JWT en `localStorage`, sin cookies de sesión; la web no escribe | — |
| Límites de tasa / abuso | los de Supabase Auth; el escritorio espacia reintentos con `backoffMs` | `src/main/services/sync.ts` |
| Verificación de webhooks | NOT APPLICABLE — no se reciben webhooks | — |
| Auditoría de dependencias | `pnpm audit --prod` antes de cada versión; `minimumReleaseAge: 1440` evita paquetes recién publicados | `pnpm-workspace.yaml` |
| Cabeceras de seguridad | Electron: CSP en `index.html`, `sandbox`, `contextIsolation`, sin `nodeIntegration`, navegación y `window.open` bloqueados. Web: cabeceras por defecto de Cloudflare; `noindex` | `src/main/index.ts`, `web/index.html` |
| Datos personales | no se guardan datos de clientes; solo emails del dueño y de la cuenta técnica en `allowed_identities` | Supabase |
| Higiene de logs | nunca se loguea la contraseña ni el token; `last_error` guarda solo el código HTTP y un mensaje corto | `src/main/services/sync.ts` |

**Reglas duras**
- Ningún secreto se commitea, se loguea ni entra a un bundle. La clave anon de Supabase es pública por diseño.
- La autorización vive en Postgres (RLS) y se evalúa en cada consulta.
- Las reglas `deny` de `.claude/settings.json` desalientan leer `.env`; no lo impiden (no hay sandbox).

Datos regulados: ninguno (ventas agregadas de un comercio, sin datos de consumidores). La
facturación fiscal está fuera de alcance.

---

## 15. Accesibilidad

**Objetivo: WCAG 2.2 AA** en ambos frontends, con énfasis en uso de mostrador (objetivos grandes, alto contraste).

### Requisitos base
| Requisito | Regla |
|---|---|
| HTML semántico | `header`/`nav`/`main`; un `h1` por pantalla; tablas con `<th>` |
| Teclado | todo operable con teclado; diálogos atrapan el foco y cierran con Escape; orden lógico |
| Foco visible | contorno 3 px `--focus` con separación 2 px (≥ 3:1) |
| Contraste | paleta de §7 (ratios medidos ahí) |
| Formularios | `<label>` en cada campo; errores como texto con `role="alert"` |
| Imágenes | no hay imágenes de contenido; íconos decorativos con `aria-hidden` |
| Movimiento | `prefers-reduced-motion` anula transiciones (`theme.css`) |
| Zoom / reflow | web usable a 320 px y 200 % de zoom sin scroll horizontal |
| Regiones vivas | "Comanda #N guardada" y estado de sincronización en `aria-live="polite"` |

### WCAG 2.2 — las que más se olvidan
| SC | Cómo se cumple |
|---|---|
| 2.4.11 Foco no oculto | sin barras fijas que tapen; los avisos no cubren botones |
| 2.5.7 Arrastre | no hay arrastre: cantidades con botones `+`/`−` |
| 2.5.8 Tamaño de objetivo | ≥ 48 px navegación, ≥ 56 px acciones, ≥ 96 px mosaicos |
| 3.3.7 Entrada redundante | el último medio de pago no se repite; los filtros conservan su valor |
| 3.3.8 Autenticación accesible | Google OAuth (sin pruebas cognitivas); la contraseña técnica admite pegar |

### Verificación
```bash
pnpm build && pnpm test:e2e tests/e2e/desktop.menu.spec.ts   # expect: exit 0 — navegación con nombres accesibles y ≥ 48 px
pnpm test:e2e:web tests/e2e/web.dashboard.spec.ts            # expect: exit 0 — sin scroll horizontal a 390 px, roles y textos
```
No hay escaneo automático axe (paquete no verificado en esta sesión). Antes del lanzamiento: recorrido
solo con teclado de vender/caja/historial, una pasada con Narrador de Windows sobre Vender, y el tablero
a 200 % de zoom en 320 px (§20.1).

---

## 16. Observabilidad y costos

### Instrumentación
| Señal | Herramienta | Qué captura | Quién mira |
|---|---|---|---|
| Errores | `console.error` del proceso main (visible al ejecutar `Nonna.exe` desde una terminal) + `sync.lastError` en Ajustes | excepciones convertidas en `INTERNAL`, fallas de copia y de sincronización | el instalador, al visitar el local |
| Estado de sync | `settings` (`sync.lastSuccessAt`, `sync.lastError`) + `device_status` en la nube | última subida, pendientes, último error | dueño (encabezado y tablero) |
| Métricas | tablero web | ventas por día/medio | dueño |
| Disponibilidad | NOT APPLICABLE — sin servidor propio; la web es estática en Cloudflare | — | — |

### Métricas que importan
| Métrica | Objetivo | Alerta en |
|---|---|---|
| Antigüedad de la última sincronización | < 5 min con internet | > 24 h → aviso `Los datos pueden estar desactualizados` en la web |
| Pendientes en outbox | 0 en estado normal | > 0 durante más de un día → revisar wifi o proyecto pausado |
| Diferencia de caja | 0 | cualquier valor ≠ 0 se muestra en rojo en Caja y en el tablero |
| Copias de seguridad | una por día con la app abierta | `Ajustes` muestra la fecha de la última; > 2 días sin copia → revisar |

### Health check
NOT APPLICABLE como endpoint: la app expone `pnpm smoke` / `Nonna.exe --smoke` (abre una base de prueba,
aplica migraciones, carga el renderer en una ventana oculta y llama al IPC) para diagnosticar una
instalación.

### Modelo de costos
| Servicio | Plan gratuito | Costo a escala v1 (1 local, ~100 comandas/día) | Costo a 10× | Precipicio |
|---|---|---|---|---|
| Supabase | 500 MB de base, pausa tras 1 semana sin actividad | USD 0 (≈ 15 MB/año de ventas) | USD 0 | la pausa por inactividad; superar 500 MB (décadas a este ritmo) |
| Cloudflare Workers static assets | solicitudes de assets estáticos gratuitas | USD 0 | USD 0 | términos de uso comercial no verificados |
| Google OAuth | gratuito | USD 0 | USD 0 | — |
| Instalador sin firma | — | USD 0 | USD 0 | si se exige firma: certificado pago |

**Costo mensual estimado: USD 0.** El mayor riesgo no es dinero sino la pausa de Supabase: si nadie usa el
proyecto una semana (p. ej. vacaciones del local), queda pausado y hay que reactivarlo a mano desde el
panel; mientras tanto la PC acumula la cola sin perder nada. El uso comercial en los planes gratuitos de
Supabase y Cloudflare **no está verificado**: el dueño debe leer los términos (§20.1).

---

## 17. Enrutamiento de modelos

NOT APPLICABLE — this project does not call an LLM at runtime.

---

## 18. Skills para usar durante el build

Ninguna es obligatoria: si una no está instalada, el constructor sigue con este blueprint y lo anota en una línea.

| Skill | Pasos | Para qué | Instalación |
|---|---|---|---|
| ui-ux-pro-max (se activa sola) | 4, 7, 8, 11, 17 | ajustar densidad y jerarquía respetando los tokens de §7 | `/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill` y luego `/plugin install ui-ux-pro-max@ui-ux-pro-max-skill` |
| frontend-design (se activa sola) | 8, 17 | pantallas de venta y tablero con identidad propia | `/plugin marketplace add anthropics/skills` y luego `/plugin install example-skills@anthropic-agent-skills` |
| playwright-cli (se activa sola) | 4, 7, 8, 9, 11, 15, 17 | depurar specs e2e de Electron y web | `npm install -g @playwright/cli@latest` y luego `playwright-cli install --skills` |
| emil-design-eng (se activa sola) | 8 | transiciones del carrito y avisos (150 ms, solo color/opacidad) | `npx skills@latest add emilkowalski/skills` |

---

## 19. Espacio de trabajo del agente

Modo bundle: los artefactos de esta sección son **archivos reales** bajo
`blueprints/nonna/workspace/`, que reflejan exactamente su ruta en el proyecto. El archivo en disco es la
fuente; esta sección lo describe y no duplica su contenido.

```
blueprints/nonna/workspace/
├── CLAUDE.md  AGENTS.md                       # §19.1 · §19.2
├── .claude/settings.json                      # §19.3
├── .claude/skills/add-ipc-channel/SKILL.md    # §19.4
├── .claude/skills/change-local-schema/SKILL.md
├── .claude/rules/data-and-sync.md  ui.md  tests.md   # §19.5
└── (configs verify-críticos)                  # §19.6
```

**La copia es una sola, segura de repetir, y la escribe §10 Bootstrap:**
`test -e .workspace-applied || { cp -R blueprints/nonna/workspace/. ./ && touch .workspace-applied; }`.
Es una compuerta con marcador: la primera corrida copia todo y crea `.workspace-applied` (commiteado);
cualquier corrida posterior no copia nada y **sale 0** (`test -e` devuelve 0), en Git Bash, Linux o
macOS por igual. Así nunca se revierte `package.json`, `pnpm-lock.yaml` ni un config que un paso editó.
No se usa `rsync` (Git for Windows no lo trae) ni `cp -n` (su código de salida al omitir cambia entre
versiones de coreutils y entre GNU y BSD).

**Los archivos copiados pasan los gates del propio proyecto:** están escritos con el estilo de
`biome.json` emitido (2 espacios, comillas dobles, punto y coma, comas finales, LF, ninguna línea de
código, JSON o CSS de más de 100 columnas — revisado archivo por archivo) y
Bootstrap corre `pnpm exec biome check --write .` una vez para reconciliar cualquier diferencia de
formato antes del primer commit. `.claude/commands/` no se emite.

### 19.1 `CLAUDE.md`
Archivo: `workspace/CLAUDE.md` (menos de 200 líneas; comandos primero). Contiene: comandos, stack,
recorrido de una venta, tabla de capas, fuentes únicas, ocho reglas de código, tokens de §7, variables,
punteros a reglas y skills, siete innegociables.

### 19.2 `AGENTS.md`
Archivo: `workspace/AGENTS.md` — neutral respecto de la herramienta: descripción, comandos,
innegociables y puntero a `CLAUDE.md`.

### 19.3 `.claude/settings.json`
Archivo: `workspace/.claude/settings.json`. Cada subcomando de cada `Verify` de §9, del Bootstrap de §10 y
del gate de §20.1 tiene su entrada exacta en `permissions.allow` (separados por `&&`, `||`, `;`, `|`):
`pnpm typecheck`, `pnpm lint`, `pnpm test` y `pnpm test:*` (cubre `pnpm test <archivo>`, `pnpm test:e2e …`,
`pnpm test:e2e:web …`), `pnpm build`, `pnpm smoke`, `pnpm pack:dir`, `pnpm dist`, `pnpm db:generate`,
`pnpm web:build`, `pnpm install`, `pnpm install --frozen-lockfile`, `pnpm exec biome check --write .`,
`pnpm exec playwright install chromium`, `pnpm exec install-electron`, `node -v`, `pnpm -v`,
`rm -f .tmp/smoke/smoke.txt`, `./release/win-unpacked/Nonna.exe --smoke`, `test:*` (para `test -f`,
`test -e` y las aserciones `test "$status" -eq N`), `cp -R blueprints/nonna/workspace/. ./`,
`touch .workspace-applied`, `git rev-parse:*`, `git add -- .`, `git checkout nonna-*` (rollback de
§9 regla 7: `git checkout nonna-NN-<slug> -- .`), `git commit:*`, `git tag:*`, y los git de
solo lectura de §20.1 (`git ls-files`, `git check-ignore`, `git log`, `git rev-list`). `grep` es de solo
lectura y no necesita entrada. Denegados: leer `.env`, `git push`, `git add -A`, `git init`,
`pnpm deploy:web`, `pnpm exec wrangler`, `pnpm dlx`, `npx`. Sin intérpretes sueltos ni comodines de
red.

### 19.4 Skills del proyecto — `.claude/skills/<nombre>/SKILL.md`
| Skill | Se activa con | Qué automatiza |
|---|---|---|
| `add-ipc-channel` | "agregar canal", "nuevo handler", "exponer X a la UI" | contrato en `src/shared/ipc.ts` → servicio con zod → handler tipado → prueba |
| `change-local-schema` | "agregar columna", "nueva tabla", "migración" | editar `schema.ts` → `pnpm db:generate` → prueba de columnas → SQL de nube nuevo si se sincroniza |

### 19.5 `.claude/rules/*.md`
| Archivo | Globs `paths` | Cubre |
|---|---|---|
| `.claude/rules/data-and-sync.md` | `src/main/**`, `drizzle/**`, `supabase/**`, `src/shared/cloud.ts`, `src/shared/reports.ts` | UUIDs, fecha comercial, servicios sin electron, transacciones + outbox, reglas de caja, migraciones, REST de sync |
| `.claude/rules/ui.md` | `src/renderer/**`, `web/**` | tamaños de objetivo, tokens, estados de carga/vacío/error, formularios accesibles |
| `.claude/rules/tests.md` | `tests/**` | bases en memoria, fechas fijas, fixtures e2e, prohibido `.only`/`.skip`, imports `.ts` |

### 19.6 Configs verify-críticos e infraestructura local

Todos emitidos como archivos completos bajo `workspace/`, en su ruta del proyecto. **No hay servicios
locales que provisionar**: SQLite es un archivo y la nube se reemplaza en las pruebas por un servidor
`node:http` que la propia prueba levanta (paso 14). No hay `docker-compose.yml`.

El **manifiesto lo escribe el blueprint** (no hay scaffolder en Bootstrap): `workspace/package.json`,
completo, con todos los scripts y versiones exactas, llega con la copia antes del primer `pnpm install`.
Ningún paso de §9 lo crea.

| Archivo | Ruta en el proyecto | Qué `Verify` lo necesitan | Resolución / entorno que lleva | Exclusión del bundle |
|---|---|---|---|---|
| `package.json` | `package.json` | todos (scripts) | `"type": "module"`, `main: out/main/index.js`, `packageManager`, `engines >=24`; ninguna variable de entorno | n/a — no recorre el árbol |
| `pnpm-workspace.yaml` | `pnpm-workspace.yaml` | Bootstrap (`pnpm install`) | `allowBuilds` esbuild/workerd en `true`, `electron-winstaller` en `false`; `nodeLinker: hoisted`; `minimumReleaseAge: 1440`; sin `packages` (no hay globs de workspace) | n/a — sin globs de paquetes |
| `.gitignore` | `.gitignore` | Checkpoints, §20.1 | `!.env.example` tras `.env.*` | n/a — el bundle se commitea a propósito como documentación |
| `.gitattributes` | `.gitattributes` | `pnpm lint` (LF en checkout de Windows) | `* text=auto eol=lf` | n/a |
| `.nvmrc`, `.env.example` | raíz | §10 | `24`; claves vacías | n/a |
| `biome.json` | `biome.json` | `pnpm lint` en todos los pasos | `css.parser.tailwindDirectives: true`; `organizeImports` apagado; VCS ignore file | `"!!**/blueprints"` en `files.includes` |
| `tsconfig.json` | `tsconfig.json` | `pnpm typecheck` en todos los pasos | `allowImportingTsExtensions: true`, `noEmit: true`, `moduleResolution: "bundler"`, `module: "preserve"`, tipos `node` y `vite/client` | `"blueprints"` en `exclude` |
| `electron.vite.config.ts` | raíz | `pnpm build`, `pnpm smoke`, `pnpm pack:dir`, `pnpm dist`, todos los e2e de escritorio | `better-sqlite3` en `external` (módulo nativo, nunca se empaqueta en el bundle); preload en formato `cjs` | n/a — entradas explícitas, no recorre el árbol |
| `vite.web.config.ts` | raíz | `pnpm web:build`, `pnpm test:e2e:web` | `envDir` raíz (Vite carga `.env` para `VITE_SUPABASE_*`); `define __NONNA_MOCK__` | n/a — `root: web` |
| `vitest.config.ts` | raíz | todos los `pnpm test …` | entorno node, `pool: "forks"` (módulo nativo), `setupFiles` | `"blueprints/**"` en `exclude` |
| `tests/setup.ts` | `tests/setup.ts` | todos los `pnpm test …` | fija `TZ` | n/a |
| `playwright.config.ts` | raíz | `pnpm test:e2e …` (pasos 4, 7, 8, 9, 11, 15, 18) | `testMatch` `desktop.*.spec.ts`; ninguna variable leída | `testIgnore: "**/blueprints/**"` |
| `playwright.web.config.ts` | raíz | `pnpm test:e2e:web …` (paso 17) | `webServer` `pnpm web:build:mock && pnpm web:preview:mock`, `baseURL` :4173 | `testIgnore: "**/blueprints/**"` |
| `tests/e2e/fixtures.ts` | `tests/e2e/fixtures.ts` | todos los e2e de escritorio | pasa `NONNA_DATA_DIR` a Electron explícitamente en `env` | n/a |
| `drizzle.config.ts` | raíz | `pnpm db:generate` (paso 2) | ninguna: no se conecta ni lee variables | n/a — esquema por ruta explícita |
| `electron-builder.yml` | raíz | `pnpm pack:dir` (1, 2), `pnpm dist` (18) | `extraResources drizzle`, `asarUnpack **/*.node`, `npmRebuild: false`, `signAndEditExecutable: false` | n/a — `files: out/**, package.json` |
| `wrangler.jsonc` | raíz | ningún gate (solo `pnpm deploy:web`, §20.1) | `assets.directory ./dist-web`, SPA | n/a |
| `src/renderer/index.html` | idem | `pnpm build` | CSP | n/a |
| `src/renderer/src/main.tsx` | idem | `pnpm build` (importa `./App.tsx`, que crea el paso 1) | tema desde `localStorage` | n/a |
| `src/renderer/src/theme.css`, `styles.css` | idem | `pnpm build`, `pnpm lint` | `@theme`, `@custom-variant` | `@source not "../../../blueprints";` |
| `web/index.html`, `web/src/styles.css` | idem | `pnpm web:build` (paso 17) | — | `@source not "../../blueprints";` |

#### Matriz de convención de resolución

**La convención, una sola vez:** imports relativos con la extensión real del archivo (`./ipc.ts`,
`./App.tsx`, `../../src/shared/reports.ts`), sin alias de ruta y sin barrels; paquetes por nombre.

| Contexto | Comando que lo ejercita | Forma | Config + ajuste que lo hace funcionar |
|---|---|---|---|
| Código main / preload / renderer | `pnpm build` | `./x.ts` | Vite (electron-vite) resuelve rutas literales con extensión; `electron.vite.config.ts` sin alias |
| Typecheck de todo | `pnpm typecheck` | `./x.ts` | `tsconfig.json` — `allowImportingTsExtensions: true` (permitido por `noEmit: true`), `moduleResolution: "bundler"` |
| Pruebas unitarias | `pnpm test` | `../../src/main/x.ts` | Vitest usa el resolvedor de Vite; `vitest.config.ts` sin alias |
| Specs e2e | `pnpm test:e2e`, `pnpm test:e2e:web` | `./fixtures.ts`, `../helpers/fake-supabase.ts` | cargador TS de Playwright con la ruta literal del archivo existente; los specs nunca importan `src/` (regla en `.claude/rules/tests.md`); única dependencia extra permitida: `better-sqlite3` en `desktop.settings.spec.ts`, que carga en el Node del runner igual que en Vitest (N-API); alternativa sin dependencias: `node:sqlite` |
| Tablero web | `pnpm web:build` | `../../src/shared/reports.ts` | Vite; `vite.web.config.ts` `root: web`, rutas relativas fuera del root permitidas |
| drizzle-kit | `pnpm db:generate` | `schema.ts` importa `drizzle-orm/sqlite-core` y `../../shared/ipc.ts` | cargador esbuild de drizzle-kit resuelve la ruta literal `.ts`; `drizzle.config.ts` apunta a `./src/main/db/schema.ts` |
| Build empaquetado | `pnpm pack:dir`, `pnpm dist` | código ya empaquetado en `out/` | electron-builder copia `out/**`; `better-sqlite3` externo se resuelve desde `node_modules` dentro del asar con el `.node` desempaquetado |
| Scripts sueltos | ninguno | — | el proyecto no tiene scripts ejecutados con `node archivo.ts`; `pnpm smoke` ejecuta el bundle compilado `out/main/index.js`. Si se agrega uno, va como prueba de Vitest |

#### Reconciliación de valores entre artefactos

| Valor compartido | Fuente única | Literal | Otras apariciones | Comparado |
|---|---|---|---|---|
| Entrada del main | `electron.vite.config.ts` — `main.build.outDir` + `entryFileNames` | `out/main/index.js` | `package.json` `main` · §3 · §19.1 · paso 1 Verify | yes |
| Preload | `electron.vite.config.ts` — `preload.build` | `out/preload/index.cjs` | `src/main/index.ts` (`../preload/index.cjs`) · paso 1 Verify · §3 · CLAUDE.md | yes |
| Renderer | `electron.vite.config.ts` — `renderer.build.outDir` | `out/renderer/index.html` | `src/main/index.ts` (`../renderer/index.html`) · paso 1 Verify · CLAUDE.md | yes |
| Archivo de smoke | `src/main/index.ts` — `runSmoke` | `.tmp/smoke/smoke.txt` | pasos 1, 2, 3, 12, 18 Verify · §20.1 · `settings.json` (`rm -f .tmp/smoke/smoke.txt`) · CLAUDE.md | yes |
| Ejecutable empaquetado | `electron-builder.yml` — `directories.output` + `productName` | `release/win-unpacked/Nonna.exe` | pasos 1, 2, 18 · §20.1 · `settings.json` | yes |
| Instalador | `electron-builder.yml` — `artifactName` + `package.json` `version` | `release/nonna-setup-1.0.0.exe` | paso 18 · §20.1 · §12 · CLAUDE.md · `docs/instalacion.md` | yes |
| Versión | `package.json` — `version` | `1.0.0` | nombre del instalador · `app:version` | yes |
| Carpeta de migraciones | `drizzle.config.ts` — `out` | `drizzle` | `electron-builder.yml` `extraResources` · `src/main/index.ts` · pruebas (`openDatabase(":memory:", "drizzle")`) · `biome.json` · `tsconfig.json` | yes |
| Esquema local | `drizzle.config.ts` — `schema` | `src/main/db/schema.ts` | `tests/unit/db.test.ts` · CLAUDE.md · §3 | yes |
| Salida web | `vite.web.config.ts` — `build.outDir` | `dist-web` | `wrangler.jsonc` `./dist-web` · `.gitignore` · `biome.json` · `tsconfig.json` · paso 17 Verify · §20.1 | yes |
| Puerto del preview web | `vite.web.config.ts` — `preview.port` | `4173` | `playwright.web.config.ts` `baseURL` y `webServer.url` | yes |
| Variable de carpeta de datos | `src/main/index.ts` | `NONNA_DATA_DIR` | `tests/e2e/fixtures.ts` · `.env.example` · §10 · CLAUDE.md | yes |
| Clave de tema | `src/renderer/src/main.tsx` | `nonna.theme` | `App.tsx` (paso 11) · CLAUDE.md | yes |
| Marcador mock | `web/src/mock.ts` — `MOCK_MARKER` | `nonna-mock-session` | paso 17 Verify · §20.1 | yes |
| Prefijo de tags | §9 regla 7 | `nonna-` | cada Checkpoint · `tasks.json` `checkpoint` · §10 (`nonna-00-bootstrap`) · §20.1 | yes |
| Ruta del bundle | §10 Bootstrap | `blueprints/` (`blueprints/nonna/workspace/`) | `biome.json` · `tsconfig.json` · `vitest.config.ts` · ambos `playwright*.config.ts` · `styles.css` (dos) · `settings.json` | yes |
| Setup de pruebas | `vitest.config.ts` — `setupFiles` | `tests/setup.ts` | §3 | yes |

Contratos cruzados ejercitados en el primer paso donde existen ambos lados: config de build ↔ `main` del
manifiesto ↔ ruta del preload ↔ ruta del renderer ↔ `window.nonna` del preload ↔ handler de
`app:version` → paso 1. Ahí `pnpm smoke` y `Nonna.exe --smoke` no solo arrancan el main: abren una
ventana oculta con las mismas `webPreferences` (sandbox, preload `../preload/index.cjs`), esperan
`loadFile` de `../renderer/index.html` y ejecutan `window.nonna.invoke('app:version', null)` en la
página; `ui=ok` solo aparece si responde `{ ok: true }`. Un preload en otra ruta, un `window.nonna`
ausente o un renderer que no carga fallan en el paso 1, también en la app empaquetada. Después:
`drizzle.config.ts` ↔ `extraResources` ↔ ruta de migraciones del main → paso 2 (smoke empaquetado
`db=ok … ui=ok`);
`vite.web.config.ts` ↔ `playwright.web.config.ts` ↔ `wrangler.jsonc` → paso 17.

#### Reconciliación de artefactos byte a byte

| Artefacto | Autor | Primer diff en | Reglas del blueprint que lo restringen | Llamada de runtime que lo produce (pin §11) | Ambas confirmadas |
|---|---|---|---|---|---|
| Literales de `formatCents`/`parsePesos` en `tests/unit/money.test.ts` (`"$ 1.234,50"`, `"$ 0,00"`, `123450`, `85000`, `null`) | paso 4 (mismo paso que el productor) | paso 4 | §5/§7: `$ ` + miles `.` + decimales `,` con dos dígitos; centavos enteros | ninguna dependiente del runtime: aritmética entera y concatenación propias, sin `Intl` ni `toLocaleString` | yes |
| Literales de pantalla en e2e (`$ 9.500,00`, `-$ 2.000,00`, `$ 500,00`) | pasos 4 y 7 | pasos 4 y 7 | misma regla de `formatCents`; signo `-` antes de `$` | ninguna (misma función propia) | yes |

No hay archivos golden ni mensajes del runtime (errores de parser, stack traces) copiados en ningún
artefacto que se compare.

---

## 20. Gate de aceptación, riesgos y registro de decisiones

### 20.1 Gate global de aceptación

El proyecto está **terminado** cuando cada comando sale 0 desde `nonna/`, con el bundle presente:

```bash
pnpm install --frozen-lockfile                          # expect: exit 0, lockfile sin cambios
pnpm typecheck                                          # expect: exit 0
pnpm lint                                               # expect: exit 0, 0 errores y 0 advertencias
pnpm test                                               # expect: exit 0, 0 failed, 0 skipped
pnpm build                                              # expect: exit 0
rm -f .tmp/smoke/smoke.txt
pnpm smoke                                              # expect: exit 0
grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt  # expect: exit 0
pnpm test:e2e                                           # expect: exit 0, 0 failed
pnpm test:e2e:web                                       # expect: exit 0, 0 failed
pnpm web:build                                          # expect: exit 0
status=0; grep -rq "nonna-mock-session" dist-web || status=$?; test "$status" -eq 1
                                                        # expect: exit 0 — 1 = la web publicable no trae el mock
pnpm dist                                               # expect: exit 0
test -f release/nonna-setup-1.0.0.exe                   # expect: exit 0
rm -f .tmp/smoke/smoke.txt
./release/win-unpacked/Nonna.exe --smoke                # expect: exit 0 — corre el artefacto empaquetado
grep -q "^NONNA_SMOKE_OK .*db=ok.*ui=ok" .tmp/smoke/smoke.txt  # expect: exit 0
```

Cada expectativa es una propiedad. Cada línea sale 0 en un build correcto; la única que espera un
código distinto de 0 lo afirma con `status=…; test "$status" -eq 1`.

**Checklist manual (post-build / lanzamiento)** — cada ítem se marca una vez:

- [ ] Cada paso tiene su tag: `git tag -l 'nonna-*'` lista `nonna-00-bootstrap` y `nonna-01-scaffold` … `nonna-18-installer`. El repositorio es el padre; Bootstrap no lo crea, crea el commit y el tag `nonna-00-bootstrap`.
- [ ] Cada archivo de *Archivos que deben commitearse* está trackeado — un archivo por invocación: `git ls-files --error-unmatch .env.example`, `git ls-files --error-unmatch pnpm-lock.yaml`, `git ls-files --error-unmatch .workspace-applied`, `git ls-files --error-unmatch supabase/migrations/0001_nonna_init.sql`, `git ls-files --error-unmatch .claude/settings.json`, `git ls-files --error-unmatch drizzle/meta/_journal.json` (cada uno exit 0). Y ninguno ignorado: `status=0; git check-ignore -q .env.example || status=$?; test "$status" -eq 1` (repetir con cada ruta, una por línea; 1 = no ignorado, 128 = uso incorrecto y falla).
- [ ] El `.gitignore` llegó en el commit de Bootstrap: `test "$(git log --diff-filter=A --format=%H -- .gitignore | tail -n 1)" = "$(git rev-list -n 1 nonna-00-bootstrap)"` sale 0.
- [ ] §10 Bootstrap se volvió a correr sobre el árbol ya construido, **salió 0**, y después `pnpm typecheck` sigue encontrando sus binarios y `package.json` conserva todas sus dependencias.
- [ ] Cada fila de *Reconciliación de valores* dice `Comparado: yes` y cada fila byte a byte `Ambas confirmadas: yes`; lint/typecheck se corrieron con el bundle presente.
- [ ] Ningún ítem de "Fuera de alcance" (§1) fue construido.
- [ ] **Términos de uso:** el dueño leyó los términos de Supabase (https://supabase.com/terms) y Cloudflare (https://www.cloudflare.com/terms/) y confirmó que el uso comercial en el plan gratuito está permitido (NO verificado por este blueprint).
- [ ] **Supabase:** crear proyecto gratuito (región `sa-east-1`); en SQL Editor pegar y ejecutar `supabase/migrations/0001_nonna_init.sql`; luego `insert into public.allowed_identities (email, role) values ('<email Google del dueño>', 'owner'), ('<email de la cuenta técnica>', 'device');` con los emails reales en minúscula.
- [ ] **Hook:** Authentication › Hooks › *Before User Created* → tipo Postgres → función `public.hook_before_user_created` → habilitar.
- [ ] **Google OAuth:** en Google Cloud Console crear un cliente OAuth "Aplicación web" con URI de redirección `https://<ref-del-proyecto>.supabase.co/auth/v1/callback`; pegar Client ID y Secret en Supabase › Authentication › Providers › Google y habilitarlo.
- [ ] **Cuenta técnica:** Supabase › Authentication › Users › *Add user* con el email técnico y una contraseña larga (marcar *Auto confirm*). Debe crearse sin error (el hook la permite porque su email está en `allowed_identities`).
- [ ] **RLS en vivo:** con la cuenta técnica configurada en Ajustes de la PC, `Sincronizar ahora` → en Supabase › Table editor aparecen filas en `comandas`. Entrar a la web con una cuenta Google que **no** es la del dueño → `Esta cuenta no tiene acceso` y en Authentication › Users no se creó ese usuario.
- [ ] **Web:** crear `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`; `pnpm exec wrangler login` (interactivo, una vez) y `pnpm deploy:web`; en Supabase › Authentication › URL Configuration poner la URL `workers.dev` como *Site URL* y en *Redirect URLs*. Abrir en el celular, `Entrar con Google` con la cuenta del dueño → se ven las ventas sincronizadas; cerrar y reabrir el navegador → la sesión persiste.
- [ ] **PC del local:** confirmar Windows 10/11 x64 y espacio en disco; instalar `release/nonna-setup-1.0.0.exe` (aceptar SmartScreen: *Más información* → *Ejecutar de todas formas*); verificar wifi; si no hay, compartir internet desde un celular por USB (anclaje USB) y comprobar que `Última sincronización` se actualiza.
- [ ] **Reloj:** la fecha/hora/zona de Windows de la PC son correctas (Argentina) y la sincronización automática de hora está activada.
- [ ] **Teclado y lector de pantalla:** vender, abrir/cerrar caja y anular solo con teclado; una pasada con Narrador sobre Vender; el tablero a 200 % de zoom a 320 px sin scroll horizontal.
- [ ] **Copias:** tras un día de uso existe `%APPDATA%\Nonna\backups\nonna-<fecha>.db`; copiar una a un pendrive.
- [ ] **Pausa de Supabase:** anotar en `docs/puesta-en-marcha.md` cómo reactivar el proyecto (Dashboard › proyecto pausado › *Restore*), y que la PC sube la cola sola al volver.

### 20.2 Registro de riesgos
| Riesgo | Prob. | Impacto | Señal temprana | Mitigación |
|---|---|---|---|---|
| Supabase pausa el proyecto tras 1 semana sin actividad | M | M | `sync.lastError` con fallas repetidas; web con aviso de desactualizada | la PC sigue vendiendo y encola; reactivar a mano (checklist); cualquier venta diaria mantiene el proyecto activo |
| Uso comercial no permitido en planes gratuitos (no verificado) | L | A | términos de Supabase/Cloudflare | el dueño los lee antes del lanzamiento (§20.1); alternativa: plan pago o mover la web a otro hosting estático |
| PC sin wifi o con internet inestable | M | M | `Pendientes` crece en Ajustes | la cola no se pierde; anclaje USB desde el celular; la web avisa si pasan > 24 h |
| Pérdida del disco de la PC antes de sincronizar | L | A | — | copia diaria en `backups/` + copia semanal a pendrive (guía); la nube recibe todo lo sincronizado |
| Reloj del equipo incorrecto | M | M | aviso `La fecha u hora del equipo parece atrasada` | checklist de hora automática; la fecha comercial usa la del equipo y se documenta |
| better-sqlite3 13 no carga dentro de Electron 45 empaquetado | L | A | el smoke empaquetado del paso 2 falla | se detecta en el paso 2, no al final; plan B: quitar `npmRebuild: false` y recompilar con `@electron/rebuild` (requiere decisión) |
| Especificaciones de la PC y versión de Windows sin confirmar | M | M | instalación lenta o que no abre | checklist §20.1 antes de instalar; Electron 45 requiere Windows 10+ x64 |
| Instalador sin firma bloqueado por SmartScreen o antivirus | M | B | aviso al instalar | guía con los pasos para aceptar; si un antivirus lo borra, agregar excepción |
| `minimumReleaseAge` rechaza un pin publicado hace < 24 h | L | B | `pnpm install` falla en Bootstrap con error de antigüedad | esperar 24 h; nunca bajar el ajuste en el build |
| Playwright con Electron es experimental | M | M | specs de escritorio inestables | `workers: 1`, timeouts amplios; no desactivar el fuse `EnableNodeCliInspectArguments` |

### 20.3 Registro de decisiones
| # | Decisión | Alternativa rechazada | Por qué | Se revierte si |
|---|---|---|---|---|
| 1 | Electron | Tauri | un solo motor, better-sqlite3 y Playwright probados, sin Rust | el instalador de ~100 MB molesta o la PC tiene muy poca RAM |
| 2 | SQLite local como verdad + sync unidireccional | Supabase como base principal | el local vende sin internet; la nube puede pausarse | hay una segunda caja que también escribe |
| 3 | REST plano con `fetch` en el escritorio | supabase-js en main | cero dependencias y prueba 100 % offline con servidor falso | se necesita realtime o storage desde la PC |
| 4 | Cuenta técnica `device` + RLS | service_role en la PC | una clave maestra en una PC de mostrador es inaceptable | Supabase ofrece claves por dispositivo con alcance limitado |
| 5 | Fecha comercial = la de apertura de la sesión | fecha de cada comanda | cierre e informe diario siempre coinciden en servicios nocturnos | el dueño quiere cortar el día a medianoche |
| 6 | Anular solo comandas de la sesión abierta | permitir anular en sesiones cerradas | el cierre es una foto inmutable | aparecen correcciones frecuentes de días pasados |
| 7 | Vistas SQL de agregados diarios para la web | traer todas las comandas al celular | un año entero son miles de filas; las vistas devuelven ~1 fila por día y medio/ítem | los informes necesitan cortes que no son por día |
| 8 | Tailwind 4 + tokens propios, sin librería de componentes | shadcn/Radix | botones grandes de mostrador, pocas pantallas | se agregan muchas pantallas administrativas |
| 9 | Estado con `useState`, sin router ni store | react-router + zustand/tanstack-query | seis pantallas, datos locales instantáneos | la app supera ~10 pantallas o comparte estado complejo |
| 10 | Cloudflare Workers static assets | Cloudflare Pages / Vercel | recomendado actual de Cloudflare, gratis, SPA nativo | los términos no permiten uso comercial gratuito |
| 11 | Sin firma ni autoactualización | certificado + electron-updater | costo cero; un solo cliente que reinstala | hay varios locales o versiones frecuentes |
| 12 | Fuentes del sistema (Segoe UI) | fuentes web empaquetadas | cero descargas, cero red, legibilidad probada en Windows | se define una identidad de marca con tipografía propia |
| 13 | Copias con `sqlite.backup()` diarias, 30 de retención | copiar el archivo `.db` a mano | copia consistente con la base abierta (WAL) | se necesita copia fuera de la PC automática |
| 14 | Proyecto de un solo paquete (sin workspaces) | monorepo app/web | lo más simple que funciona; web y escritorio comparten `src/shared` por ruta | la web crece hasta necesitar su propio ciclo de versiones |

### 20.4 Qué construir después
1. **Impresión de comandas** — cuando el dueño compre una impresora térmica.
2. **Facturación AFIP/ARCA** — cuando el local deba facturar electrónicamente desde el mostrador.
3. **Pagos mixtos** — si dividir un pago se vuelve frecuente.
4. **Actualización automática** — si hay más de un local o versiones frecuentes.
5. **Stock básico de insumos** — cuando el dueño quiera faltantes por sistema.

---

*Fin del blueprint. El orden de construcción es §9. Detenerse cuando §20.1 esté en verde.*
