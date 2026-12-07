# Puesta en marcha

Checklist para dejar Nonna funcionando con la nube. Los textos entre `<…>` los completa el dueño.

## Cuentas

- [ ] Aceptar los términos de uso de Supabase.
- [ ] Aceptar los términos de uso de Cloudflare.

## Supabase

- [ ] Crear el proyecto en la región `sa-east-1`.
- [ ] En SQL Editor, pegar y ejecutar `supabase/migrations/0001_nonna_init.sql`.
- [ ] Después, pegar y ejecutar `supabase/migrations/0002_nonna_grants.sql` (permisos de la API).
- [ ] Ejecutar, con los emails reales en minúscula:
  `insert into public.allowed_identities (email, role) values ('<email Google del dueño>', 'owner'), ('<email de la cuenta técnica>', 'device');`
- [ ] Authentication › Hooks: habilitar *Before User Created* (Postgres, `public.hook_before_user_created`).
- [ ] Crear la cuenta técnica en Authentication › Users, con *Auto confirm*.

## Google

- [ ] En Google Cloud, crear un cliente OAuth "Aplicación web" con redirección `https://<ref-del-proyecto>.supabase.co/auth/v1/callback`.
- [ ] En Supabase, activar el proveedor Google con ese cliente.

## Prueba de seguridad

- [ ] La PC del local sincroniza (`Sincronizar ahora` en Ajustes).
- [ ] Una cuenta Google ajena ve `Esta cuenta no tiene acceso` y no queda creada en Authentication › Users.

## Tablero web

- [ ] Crear `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (Project Settings › API; clave pública).
- [ ] Correr `pnpm exec wrangler login` (lo hace una persona, nunca el build).
- [ ] Correr `pnpm deploy:web`.
- [ ] En Supabase › Authentication › URL Configuration, poner como Site URL y en Redirect URLs la URL `workers.dev` publicada.
- [ ] Entrar con la cuenta Google del dueño y ver las ventas.

## La PC del local

- [ ] Windows 10/11 de 64 bits.
- [ ] Fecha y hora automáticas.
- [ ] Internet por wifi, o anclaje USB desde el celular.
- [ ] Instalar con `docs/instalacion.md`.

## Accesibilidad (a mano)

- [ ] Vender, abrir caja, cerrar caja y anular una comanda usando solo el teclado.
- [ ] Hacer una pasada con Narrador (`Windows + Ctrl + Enter`) por la pantalla `Vender`.
- [ ] Abrir el tablero web a 200 % de zoom en 320 px de ancho: no debe haber scroll horizontal.

## Si el proyecto está pausado

Supabase pausa los proyectos gratuitos sin uso. Entrar al Dashboard y tocar *Restore*. Las ventas pendientes se suben solas después.
