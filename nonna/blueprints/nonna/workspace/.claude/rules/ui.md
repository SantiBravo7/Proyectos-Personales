---
description: Interfaz de mostrador (renderer) y tablero web
paths:
  - "src/renderer/**"
  - "web/**"
---

# Interfaz

- Pocos clics, botones grandes: acciones principales ≥ 56 px de alto, navegación ≥ 48 px, mosaicos de producto ≥ 96 px. Nada por debajo de 44 × 44 px.
- Solo clases de token (`bg-primary`, `text-fg`, `border-border`, `rounded-control` para controles, `rounded-card` para tarjetas — utilidades que Tailwind 4 genera desde `--radius-control` / `--radius-card` de `theme.css`). Ningún hex ni `px` arbitrario en componentes.
- Navegación del escritorio: botones `Vender`, `Caja`, `Historial`, `Informes`, `Menú`, `Ajustes` (estado en `App.tsx`, sin router).
- El renderer habla con main solo por `window.nonna.invoke(canal, entrada)` y siempre maneja `result.ok === false` mostrando `error.message`.
- Montos: entrada con `parsePesos`, salida con `formatCents`. Fechas con los helpers de `src/shared/dates.ts` (no `Intl`, para salida estable).
- Cada lista o pantalla asíncrona tiene estado de carga (`Cargando…`), vacío (texto explícito) y error (mensaje + botón `Reintentar`).
- Formularios: `<label>` asociado a cada input, errores como texto (`role="alert"`), nunca solo color.
- Todo `<button>` lleva `type="button"` o `type="submit"`. Diálogos con `role="dialog"` y `aria-modal="true"`, cierran con Escape.
- Avisos de estado (comanda guardada, sincronización) en una región `aria-live="polite"`.
- Web: mobile-first, sin scroll horizontal a 320 px, ancho máximo 960 px. Solo lectura: ningún botón que modifique datos.
- Nunca cargar contenido remoto en la ventana de Electron; nunca `window.open` a URLs externas.
