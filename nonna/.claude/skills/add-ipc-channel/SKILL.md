---
name: add-ipc-channel
description: Agregar o cambiar un canal IPC de la app de escritorio (renderer ↔ main). Usar cuando haya que exponer una operación nueva al renderer, por ejemplo "agregar canal", "nuevo handler", "exponer X a la UI".
---

# Agregar un canal IPC

## Cuándo usar
Una pantalla necesita leer o modificar algo que vive en el proceso main.

## Pasos
1. En `src/shared/ipc.ts`: agregar la entrada a `IpcContract` (`input` y `output`) y el nombre a `IPC_CHANNELS`.
2. En `src/main/services/<dominio>.ts`: función pura `(db, input: unknown, now: Date) => Result<T>` que valida con zod.
3. En `src/main/ipc.ts`: agregar el handler al objeto tipado `IpcHandlers` llamando al servicio.
4. Prueba unitaria del servicio en `tests/unit/<dominio>.test.ts` (camino feliz + un error con su `code`).
5. Si la operación cambia datos que la nube ve, `enqueue` en la misma transacción.

## Verify
```bash
pnpm typecheck                         # expect: exit 0 — si falta el handler, no compila
pnpm test tests/unit/ipc-contract.test.ts   # expect: exit 0 — cada canal listado una vez
pnpm test                              # expect: exit 0, 0 failed
```

## No hacer
- No llamar `ipcMain.handle` fuera de `src/main/ipc.ts`.
- No confiar en precios ni totales que mande el renderer.
- No importar `electron` desde `src/main/services/**`.
