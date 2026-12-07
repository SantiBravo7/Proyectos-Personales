-- Permisos de la API. Los proyectos nuevos de Supabase ya no exponen las tablas de `public` sin un
-- grant explícito. Qué filas ve o escribe cada cuenta lo siguen decidiendo las políticas RLS de 0001.
-- Nadie recibe `delete`, `anon` no recibe nada y `allowed_identities` queda fuera de la API.

grant usage on schema public to authenticated;

grant select, insert, update on
  public.cash_sessions,
  public.comandas,
  public.comanda_lines,
  public.retiros,
  public.device_status
to authenticated;

grant select on
  public.report_daily_payments,
  public.report_daily_items,
  public.report_daily_retiros
to authenticated;
