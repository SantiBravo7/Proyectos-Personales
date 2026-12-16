# Nonna — instrucciones para agentes

Punto de venta offline (Electron + SQLite) para una rotisería. Sin nube ni tablero web.

## Comandos (desde `nonna/`, Git Bash)

| Tarea | Comando |
|---|---|
| Instalar | `pnpm install` |
| Typecheck · Lint | `pnpm typecheck` · `pnpm lint` |
| Unitarias | `pnpm test` (un archivo: `pnpm test tests/unit/<archivo>.test.ts`) |
| Compilar + smoke | `pnpm build && pnpm smoke` (escribe `.tmp/smoke/smoke.txt`) |
| E2E | `pnpm test:e2e` (tras `pnpm build`) |
| Instalador | `pnpm dist` |

Gate: `pnpm typecheck && pnpm lint && pnpm test` antes de dar algo por terminado.

## Innegociable

1. Los datos locales son la verdad.
2. Nunca borrar comandas ni ítems: se anulan / desactivan; las líneas guardan nombre y precio.
3. Nunca secretos en el repo.
4. Repo padre: nunca `git init` ni `git add -A`; `git add -- .` y `git commit … -- .` desde `nonna/`.
5. Nunca editar `drizzle/`, `out/`, `release/` a mano.
6. Nunca editar un comando de verificación para que pase.

Arquitectura, límites entre capas y tokens de diseño: `CLAUDE.md` en este directorio (fuente de verdad).
