-- Nonna: esquema de nube (Supabase). Se aplica UNA vez, a mano, en el SQL Editor.
-- Nunca editar después de aplicado: los cambios van en 0002_*.sql.
-- Roles de la app: 'owner' (dueño, lee desde la web) y 'device' (cuenta técnica de la PC, escribe).

-- 1. Quién puede entrar ------------------------------------------------------------------------
create table public.allowed_identities (
  email text primary key check (email = lower(email)),
  role text not null check (role in ('owner', 'device'))
);
alter table public.allowed_identities enable row level security;
-- Sin políticas: nadie la lee por la API. La leen nonna_role() y el hook (security definer).
revoke all on public.allowed_identities from anon, authenticated;

create or replace function public.nonna_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select ai.role
  from public.allowed_identities ai
  where ai.email = lower(coalesce(auth.jwt() ->> 'email', ''))
$$;
revoke all on function public.nonna_role() from public, anon;
grant execute on function public.nonna_role() to authenticated;

-- 2. Tablas espejo de SQLite (mismos nombres de columna) ---------------------------------------
create table public.cash_sessions (
  id uuid primary key,
  business_date date not null,
  opened_at timestamptz not null,
  opening_cents bigint not null check (opening_cents >= 0),
  closed_at timestamptz,
  cash_sales_cents bigint,
  retiros_cents bigint,
  expected_cents bigint,
  counted_cents bigint,
  difference_cents bigint,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);
create index cash_sessions_business_date_idx on public.cash_sessions (business_date);

create table public.comandas (
  id uuid primary key,
  session_id uuid not null references public.cash_sessions (id),
  number integer not null,
  business_date date not null,
  created_at timestamptz not null,
  payment_method text not null check (payment_method in ('efectivo', 'transferencia', 'tarjeta')),
  total_cents bigint not null check (total_cents >= 0),
  voided_at timestamptz,
  void_reason text,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);
create index comandas_business_date_idx on public.comandas (business_date);
create index comandas_session_id_idx on public.comandas (session_id);

create table public.comanda_lines (
  id uuid primary key,
  comanda_id uuid not null references public.comandas (id),
  position integer not null,
  item_id uuid not null,
  item_kind text not null check (item_kind in ('dish', 'drink')),
  item_name text not null,
  item_unit_cents bigint not null,
  garnish_id uuid,
  garnish_name text,
  garnish_unit_cents bigint not null default 0,
  quantity integer not null check (quantity between 1 and 99),
  line_total_cents bigint not null,
  synced_at timestamptz not null default now()
);
create index comanda_lines_comanda_id_idx on public.comanda_lines (comanda_id);

create table public.retiros (
  id uuid primary key,
  session_id uuid not null references public.cash_sessions (id),
  business_date date not null,
  created_at timestamptz not null,
  amount_cents bigint not null check (amount_cents > 0),
  reason text not null,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now()
);
create index retiros_business_date_idx on public.retiros (business_date);

create table public.device_status (
  device_id uuid primary key,
  last_sync_at timestamptz not null,
  app_version text not null,
  pending_count integer not null default 0
);

-- 3. Seguridad por filas: owner y device leen, solo device escribe, nadie borra ---------------
alter table public.cash_sessions enable row level security;
alter table public.comandas enable row level security;
alter table public.comanda_lines enable row level security;
alter table public.retiros enable row level security;
alter table public.device_status enable row level security;

revoke all on public.cash_sessions from anon;
revoke all on public.comandas from anon;
revoke all on public.comanda_lines from anon;
revoke all on public.retiros from anon;
revoke all on public.device_status from anon;

create policy cash_sessions_select on public.cash_sessions for select to authenticated
  using (public.nonna_role() in ('owner', 'device'));
create policy cash_sessions_insert on public.cash_sessions for insert to authenticated
  with check (public.nonna_role() = 'device');
create policy cash_sessions_update on public.cash_sessions for update to authenticated
  using (public.nonna_role() = 'device') with check (public.nonna_role() = 'device');

create policy comandas_select on public.comandas for select to authenticated
  using (public.nonna_role() in ('owner', 'device'));
create policy comandas_insert on public.comandas for insert to authenticated
  with check (public.nonna_role() = 'device');
create policy comandas_update on public.comandas for update to authenticated
  using (public.nonna_role() = 'device') with check (public.nonna_role() = 'device');

create policy comanda_lines_select on public.comanda_lines for select to authenticated
  using (public.nonna_role() in ('owner', 'device'));
create policy comanda_lines_insert on public.comanda_lines for insert to authenticated
  with check (public.nonna_role() = 'device');
create policy comanda_lines_update on public.comanda_lines for update to authenticated
  using (public.nonna_role() = 'device') with check (public.nonna_role() = 'device');

create policy retiros_select on public.retiros for select to authenticated
  using (public.nonna_role() in ('owner', 'device'));
create policy retiros_insert on public.retiros for insert to authenticated
  with check (public.nonna_role() = 'device');
create policy retiros_update on public.retiros for update to authenticated
  using (public.nonna_role() = 'device') with check (public.nonna_role() = 'device');

create policy device_status_select on public.device_status for select to authenticated
  using (public.nonna_role() in ('owner', 'device'));
create policy device_status_insert on public.device_status for insert to authenticated
  with check (public.nonna_role() = 'device');
create policy device_status_update on public.device_status for update to authenticated
  using (public.nonna_role() = 'device') with check (public.nonna_role() = 'device');

-- 4. Vistas de agregados diarios para la web (respetan RLS del que consulta) -------------------
create view public.report_daily_payments with (security_invoker = true) as
  select
    c.business_date,
    c.payment_method,
    count(*)::integer as comandas,
    sum(c.total_cents)::bigint as total_cents
  from public.comandas c
  where c.voided_at is null
  group by c.business_date, c.payment_method;

create view public.report_daily_items with (security_invoker = true) as
  select
    c.business_date,
    l.item_kind as kind,
    l.item_name as name,
    sum(l.quantity)::integer as quantity,
    sum(l.item_unit_cents * l.quantity)::bigint as total_cents
  from public.comanda_lines l
  join public.comandas c on c.id = l.comanda_id
  where c.voided_at is null
  group by c.business_date, l.item_kind, l.item_name
  union all
  select
    c.business_date,
    'garnish'::text as kind,
    l.garnish_name as name,
    sum(l.quantity)::integer as quantity,
    sum(l.garnish_unit_cents * l.quantity)::bigint as total_cents
  from public.comanda_lines l
  join public.comandas c on c.id = l.comanda_id
  where c.voided_at is null and l.garnish_id is not null
  group by c.business_date, l.garnish_name;

create view public.report_daily_retiros with (security_invoker = true) as
  select
    r.business_date,
    count(*)::integer as count,
    sum(r.amount_cents)::bigint as total_cents
  from public.retiros r
  group by r.business_date;

revoke all on public.report_daily_payments from anon;
revoke all on public.report_daily_items from anon;
revoke all on public.report_daily_retiros from anon;

-- 5. Hook "Before User Created": solo se crean usuarios cuyo email está en allowed_identities ---
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  user_email text := lower(coalesce(event -> 'user' ->> 'email', ''));
begin
  if exists (select 1 from public.allowed_identities ai where ai.email = user_email) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'Esta cuenta no tiene acceso a Nonna.'
    )
  );
end;
$$;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
revoke execute on function public.hook_before_user_created(jsonb) from authenticated, anon, public;
