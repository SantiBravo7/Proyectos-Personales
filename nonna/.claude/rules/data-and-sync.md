---
description: Datos locales, migraciones, reglas de caja y sincronización con Supabase
paths:
  - "src/main/**"
  - "drizzle/**"
  - "supabase/**"
  - "src/shared/cloud.ts"
  - "src/shared/reports.ts"
---

# Datos y sincronización

- Toda tabla de dominio usa `id` texto UUID (`crypto.randomUUID()`), nunca autoincremento. Solo `outbox.id` es autoincremental.
- Timestamps en ISO UTC (`toISOString()`); `business_date` es `YYYY-MM-DD` y sale de la **sesión de caja** (fecha local en que se abrió), no de la hora de la comanda.
- `src/main/services/**` no importa `electron`: recibe `db` y `now: Date` por parámetro. Así Vitest los prueba con `openDatabase(":memory:", "drizzle")`.
- Cada servicio valida su entrada `unknown` con zod y devuelve `Result<T>`; errores con `fail(code, mensaje)` en castellano.
- Escrituras de varias filas: `db.transaction((tx) => { … })` (síncrona en better-sqlite3). El `enqueue(tx, …)` de `outbox` va **dentro** de esa transacción.
- Reglas de caja: una sola sesión abierta; vender o retirar exige sesión abierta (`NO_OPEN_SESSION`); un retiro no puede superar el efectivo esperado (`INSUFFICIENT_CASH`); solo se anulan comandas de la sesión abierta (`SESSION_CLOSED`); el cierre guarda una foto (`expected_cents`, `counted_cents`, `difference_cents`) que nada modifica después.
- Esperado en caja = fondo + ventas en `efectivo` no anuladas − retiros.
- Cambiar el esquema: editar `src/main/db/schema.ts`, correr `pnpm db:generate`, confirmar con `pnpm test tests/unit/db.test.ts`. Nunca editar `drizzle/` a mano; las migraciones son solo hacia adelante.
- Nube: el SQL vive en `supabase/migrations/0001_nonna_init.sql` y se aplica a mano (checklist §20.1). Las columnas en la nube se llaman igual que en SQLite; `src/shared/cloud.ts` es el único mapeo.
- La sincronización usa REST plano (`/auth/v1/token?grant_type=password`, `/rest/v1/<tabla>?on_conflict=id`) con la cuenta técnica del equipo. Nunca `service_role`, nunca borrar en la nube.
- Orden de subida: `cash_sessions` → `comandas` → `comanda_lines` → `retiros`, luego `device_status`.
- Un fallo de red o un proyecto pausado nunca lanza hacia la UI: queda en `outbox` con `attempts`, `last_error`, `next_attempt_at`.
