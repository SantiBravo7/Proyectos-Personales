# Nonna — instrucciones para agentes

Punto de venta offline (Electron + SQLite) para una rotisería, con sincronización a Supabase y un
tablero web de solo lectura.

## Comandos (desde `nonna/`, Git Bash)

| Tarea | Comando |
|---|---|
| Instalar | `pnpm install` |
| Typecheck · Lint | `pnpm typecheck` · `pnpm lint` |
| Unitarias | `pnpm test` (un archivo: `pnpm test tests/unit/<archivo>.test.ts`) |
| Compilar + smoke | `pnpm build && pnpm smoke` (escribe `.tmp/smoke/smoke.txt`) |
| E2E | `pnpm test:e2e` (escritorio, tras `pnpm build`) · `pnpm test:e2e:web` |
| Instalador | `pnpm dist` |

Gate: `pnpm typecheck && pnpm lint && pnpm test` antes de dar algo por terminado.

## Innegociable

1. Los datos locales son la verdad; la sincronización nunca bloquea ventas.
2. Nunca borrar comandas ni ítems: se anulan / desactivan; las líneas guardan nombre y precio.
3. Nunca `service_role` ni secretos en el repo o en los bundles.
4. Repo padre: nunca `git init` ni `git add -A`; `git add -- .` y `git commit … -- .` desde `nonna/`.
5. Nunca editar `drizzle/`, `out/`, `release/`, `dist-web/` a mano.
6. Nunca editar un comando de verificación para que pase.

Arquitectura, límites entre capas y tokens de diseño: `CLAUDE.md` en este directorio (fuente de verdad).
