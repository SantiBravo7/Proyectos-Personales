---
description: Convenciones de pruebas unitarias y e2e
paths:
  - "tests/**"
---

# Pruebas

- Unitarias en `tests/unit/*.test.ts` (Vitest, entorno node). Base de datos: `openDatabase(":memory:", "drizzle")` nueva por prueba. Sin red: la nube se prueba contra `tests/helpers/fake-supabase.ts` (servidor `node:http` en el puerto 0).
- Fechas en pruebas: construir con `new Date(2026, 11, 5, 23, 30)` (componentes locales) y pasar `now` al servicio. Nunca depender del reloj real.
- E2E de escritorio en `tests/e2e/desktop.<área>.spec.ts`; importan `test`, `expect`, `invoke`, `launchApp`, `firstPage` de `./fixtures.ts`. Requieren `pnpm build` antes.
- E2E web en `tests/e2e/web.<área>.spec.ts`; corren contra la compilación mock (`__NONNA_MOCK__`), nunca contra Supabase real.
- Localizar por rol y nombre accesible (`getByRole("button", { name: "Cobrar" })`); `data-testid` solo para montos y contadores.
- Afirmar propiedades, no conteos del blueprint: "el total es la suma de los medios de pago", no "hay 7 filas".
- Prohibido `.only` y `.skip` en código commiteado.
- Imports relativos con extensión `.ts`. Los specs e2e no importan código de `src/` (Playwright tiene su propio cargador): solo `./fixtures.ts`, `../helpers/fake-supabase.ts` y `@playwright/test`. Única excepción: `tests/e2e/desktop.settings.spec.ts` puede importar `better-sqlite3` para abrir `nonna.db` **después de cerrar la app** y revisar `settings`. Carga en el Node del runner de Playwright igual que en Vitest (módulo N-API con `prebuilds/win32-x64.node`, estable entre versiones de Node y Electron). Si fallara al cargar ahí, usar `node:sqlite` (`DatabaseSync`, incluido en Node ≥ 22.5) en ese spec, sin agregar dependencias.
