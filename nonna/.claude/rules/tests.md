---
description: Convenciones de pruebas unitarias y e2e
paths:
  - "tests/**"
---

# Pruebas

- Unitarias en `tests/unit/*.test.ts` (Vitest, entorno node). Base de datos: `openDatabase(":memory:", "drizzle")` nueva por prueba.
- Fechas en pruebas: construir con `new Date(2026, 11, 5, 23, 30)` (componentes locales) y pasar `now` al servicio. Nunca depender del reloj real.
- E2E de escritorio en `tests/e2e/desktop.<área>.spec.ts`; importan `test`, `expect`, `invoke`, `launchApp`, `firstPage` de `./fixtures.ts`. Requieren `pnpm build` antes.
- Localizar por rol y nombre accesible (`getByRole("button", { name: "Cobrar" })`); `data-testid` solo para montos y contadores.
- Afirmar propiedades, no conteos del blueprint: "el total es la suma de los medios de pago", no "hay 7 filas".
- Prohibido `.only` y `.skip` en código commiteado.
- Imports relativos con extensión `.ts`. Los specs e2e no importan código de `src/` (Playwright tiene su propio cargador): solo `./fixtures.ts` y `@playwright/test`.
