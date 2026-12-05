---
name: change-local-schema
description: Cambiar el esquema SQLite local (tablas o columnas) y su migración. Usar cuando se diga "agregar columna", "nueva tabla", "cambiar el esquema", "migración".
---

# Cambiar el esquema local

## Cuándo usar
Hace falta guardar un dato nuevo en la base local de la PC.

## Pasos
1. Editar `src/main/db/schema.ts` (columnas nuevas: con `default` o nullable, para abrir bases viejas).
2. `pnpm db:generate` — genera la migración nueva en `drizzle/` (nombre elegido por drizzle-kit; no renombrar).
3. Si la columna se sincroniza: agregarla en `src/shared/cloud.ts` y en un archivo SQL nuevo `supabase/migrations/0002_<tema>.sql` (nunca editar `0001` ya aplicado).
4. Correr las pruebas de base.

## Verify
```bash
pnpm db:generate                       # expect: exit 0
pnpm test tests/unit/db.test.ts        # expect: exit 0 — columnas del esquema = columnas reales
pnpm build && pnpm smoke               # expect: exit 0 — la app migra una base existente al iniciar
```

## No hacer
- No editar ni borrar archivos de `drizzle/`.
- No hacer migraciones destructivas (borrar columnas con datos): la PC del cliente tiene datos reales.
