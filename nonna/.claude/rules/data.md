---
description: Datos locales, migraciones y reglas de caja
paths:
  - "src/main/**"
  - "drizzle/**"
  - "src/shared/reports.ts"
---

# Datos

- Toda tabla de dominio usa `id` texto UUID (`crypto.randomUUID()`), nunca autoincremento.
- Timestamps en ISO UTC (`toISOString()`); `business_date` es `YYYY-MM-DD` y sale de la **sesión de caja** (fecha local en que se abrió), no de la hora de la comanda.
- `src/main/services/**` no importa `electron`: recibe `db` y `now: Date` por parámetro. Así Vitest los prueba con `openDatabase(":memory:", "drizzle")`.
- Cada servicio valida su entrada `unknown` con zod y devuelve `Result<T>`; errores con `fail(code, mensaje)` en castellano.
- Escrituras de varias filas: `db.transaction((tx) => { … })` (síncrona en better-sqlite3).
- Reglas de caja: una sola sesión abierta; vender o retirar exige sesión abierta (`NO_OPEN_SESSION`); un retiro no puede superar el efectivo esperado (`INSUFFICIENT_CASH`); solo se anulan comandas de la sesión abierta (`SESSION_CLOSED`); el cierre guarda una foto (`expected_cents`, `counted_cents`, `difference_cents`) que nada modifica después.
- Esperado en caja = fondo + ventas en `efectivo` no anuladas − retiros.
- Cambiar el esquema: editar `src/main/db/schema.ts`, correr `pnpm db:generate`, confirmar con `pnpm test tests/unit/db.test.ts`. Nunca editar `drizzle/` a mano; las migraciones son solo hacia adelante.
