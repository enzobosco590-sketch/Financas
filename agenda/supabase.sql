-- Horário Marcado: banco multi-empresa para a fase 2 (Supabase).
-- Como usar: no painel do Supabase, abra SQL Editor, cole este arquivo inteiro e clique em Run.
-- Cada salão tem um dono (login do Supabase Auth). O cliente final não faz login:
-- ele só usa as funções públicas no fim do arquivo, que nunca mostram dados de outros clientes.

create extension if not exists btree_gist;

-- Você (dono do sistema). Coloque o e-mail do seu login de administrador no fim deste arquivo.
create table if not exists admins (email text primary key);

-- Data de hoje no horário de Brasília (o servidor do Supabase roda em UTC).
create or replace function local_today() returns date language sql stable as
  $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create or replace function jwt_email() returns text language sql stable as
  $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create table if not exists salons (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  owner_email text,                   -- e-mail do login do dono do salão
  logo text default '',               -- imagem pequena (data URL)
  slug text unique not null,          -- parte do link: #/s/<slug>
  name text not null,
  city text default '',
  address text default '',
  whatsapp text default '',
  step int not null default 30,       -- intervalo da agenda em minutos
  min_notice int not null default 60, -- antecedência mínima em minutos
  max_days int not null default 21,
  active boolean not null default true,
  plan numeric(10,2) not null default 79,
  paid_until date not null default current_date + 14,
  created_at timestamptz default now()
);

alter table salons add column if not exists owner_email text;
alter table salons add column if not exists logo text default '';

create table if not exists services (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  name text not null, price numeric(10,2) not null default 0, dur int not null default 30,
  active boolean not null default true
);
alter table services add column if not exists category text not null default '';

create table if not exists pros (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  name text not null,
  days int[] not null default '{2,3,4,5,6}',  -- 0=domingo ... 6=sábado
  start_t time not null default '09:00', end_t time not null default '19:00',
  lunch_start time, lunch_end time,
  active boolean not null default true
);

create table if not exists appointments (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  service_id uuid references services on delete set null,
  pro_id uuid not null references pros on delete cascade,
  day date not null, start_t time not null, dur int not null,
  client text not null, phone text not null default '',
  price numeric(10,2) not null default 0,
  status text not null default 'confirmado' check (status in ('confirmado','concluido','faltou','cancelado')),
  origin text not null default 'online', cancel_by text,
  created_at timestamptz default now(),
  slot tsrange generated always as (tsrange(day + start_t, day + start_t + make_interval(mins => dur))) stored
);
-- Impede dois agendamentos no mesmo horário do mesmo profissional, mesmo se dois clientes clicarem juntos.
-- Encaixes feitos pelo dono usam origin='balcao' e podem sobrepor.
alter table appointments drop constraint if exists no_overlap;
alter table appointments add constraint no_overlap exclude using gist (pro_id with =, slot with &&)
  where (status <> 'cancelado' and origin = 'online');
create index if not exists appt_salon_day on appointments (salon_id, day);

create table if not exists blocks (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references salons on delete cascade,
  pro_id uuid not null references pros on delete cascade,
  day date not null, start_t time not null, end_t time not null, note text default ''
);

-- ---------- segurança (RLS): cada dono só vê o próprio salão; você vê todos ----------
create or replace function is_admin() returns boolean language sql stable security definer set search_path = public as
  $$ select exists(select 1 from admins where lower(email) = jwt_email() and jwt_email() <> '') $$;
create or replace function is_owner(o uuid, e text) returns boolean language sql stable as
  $$ select (o is not null and o = auth.uid()) or (e is not null and lower(e) = jwt_email() and jwt_email() <> '') $$;
create or replace function owns(s uuid) returns boolean language sql stable security definer set search_path = public as
  $$ select exists(select 1 from salons where id = s and is_owner(owner_id, owner_email)) or is_admin() $$;

alter table admins enable row level security;
alter table salons enable row level security;
alter table services enable row level security;
alter table pros enable row level security;
alter table appointments enable row level security;
alter table blocks enable row level security;

drop policy if exists salons_owner_read on salons;
drop policy if exists salons_owner_upd on salons;
drop policy if exists salons_admin on salons;
create policy salons_owner_read on salons for select using (is_owner(owner_id, owner_email) or is_admin());
create policy salons_owner_upd on salons for update using (is_owner(owner_id, owner_email) or is_admin());
create policy salons_admin on salons for all using (is_admin()) with check (is_admin());
-- O dono não pode mudar a própria mensalidade nem se desbloquear:
create or replace function guard_salon() returns trigger language plpgsql as $$
begin
  -- só vale para quem entra pelo app; você no SQL Editor do Supabase pode mudar tudo
  if current_user in ('anon', 'authenticated') and not is_admin() then
    new.active := old.active; new.plan := old.plan; new.paid_until := old.paid_until; new.owner_id := old.owner_id;
    new.owner_email := old.owner_email; new.slug := old.slug;
  end if;
  return new;
end $$;
drop trigger if exists guard_salon on salons;
create trigger guard_salon before update on salons for each row execute function guard_salon();

drop policy if exists own_services on services;
drop policy if exists own_pros on pros;
drop policy if exists own_appts on appointments;
drop policy if exists own_blocks on blocks;
create policy own_services on services for all using (owns(salon_id)) with check (owns(salon_id));
create policy own_pros on pros for all using (owns(salon_id)) with check (owns(salon_id));
create policy own_appts on appointments for all using (owns(salon_id)) with check (owns(salon_id));
create policy own_blocks on blocks for all using (owns(salon_id)) with check (owns(salon_id));

-- ---------- funções públicas (página do cliente, sem login) ----------
-- Dados do salão + horários ocupados (sem nomes de clientes) a partir de hoje.
create or replace function public_salon(p_slug text) returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'salon', json_build_object('id', s.id, 'slug', s.slug, 'name', s.name, 'city', s.city, 'address', s.address, 'logo', s.logo,
             'whatsapp', s.whatsapp, 'step', s.step, 'min_notice', s.min_notice, 'max_days', s.max_days,
             'active', s.active and s.paid_until >= local_today() - 5),
    'services', coalesce((select json_agg(x order by x.name) from (select id, name, price, dur, category from services where salon_id = s.id and active) x), '[]'),
    'pros', coalesce((select json_agg(x order by x.name) from (select id, name, days, start_t, end_t, lunch_start, lunch_end from pros where salon_id = s.id and active) x), '[]'),
    'busy', coalesce((select json_agg(x) from (
        select pro_id, day, start_t, (start_t + make_interval(mins => dur))::time as end_t from appointments
          where salon_id = s.id and status <> 'cancelado' and day >= local_today()
        union all
        select pro_id, day, start_t, end_t from blocks where salon_id = s.id and day >= local_today()) x), '[]'))
  from salons s where s.slug = p_slug
$$;

-- Marca um horário. Recusa se o salão estiver bloqueado ou se o horário já estiver ocupado.
create or replace function book(p_slug text, p_service uuid, p_pro uuid, p_day date, p_time time, p_client text, p_phone text)
returns uuid language plpgsql security definer set search_path = public as $$
declare s salons; sv services; pr pros; new_id uuid;
begin
  select * into s from salons where slug = p_slug;
  if s.id is null or not s.active or s.paid_until < local_today() - 5 then raise exception 'agenda indisponivel'; end if;
  select * into sv from services where id = p_service and salon_id = s.id and active;
  select * into pr from pros where id = p_pro and salon_id = s.id and active;
  if sv.id is null or pr.id is null then raise exception 'servico ou profissional invalido'; end if;
  if length(trim(p_client)) < 2 or length(regexp_replace(p_phone, '\D', '', 'g')) < 10 then raise exception 'dados invalidos'; end if;
  if p_day < local_today() or p_day > local_today() + s.max_days then raise exception 'dia fora da agenda'; end if;
  if not (extract(dow from p_day)::int = any(pr.days)) then raise exception 'profissional nao trabalha neste dia'; end if;
  if p_time < pr.start_t or (p_time + make_interval(mins => sv.dur)) > pr.end_t then raise exception 'fora do expediente'; end if;
  if pr.lunch_start is not null and p_time < pr.lunch_end and (p_time + make_interval(mins => sv.dur)) > pr.lunch_start then raise exception 'horario de almoco'; end if;
  if exists(select 1 from blocks where pro_id = pr.id and day = p_day and p_time < end_t and (p_time + make_interval(mins => sv.dur)) > start_t) then raise exception 'horario bloqueado'; end if;
  if exists(select 1 from appointments where pro_id = pr.id and day = p_day and status <> 'cancelado'
            and p_time < start_t + make_interval(mins => dur) and (p_time + make_interval(mins => sv.dur)) > start_t) then raise exception 'horario ocupado'; end if;
  insert into appointments (salon_id, service_id, pro_id, day, start_t, dur, client, phone, price)
    values (s.id, sv.id, pr.id, p_day, p_time, sv.dur, trim(p_client), regexp_replace(p_phone, '\D', '', 'g'), sv.price)
    returning id into new_id;
  return new_id;
end $$;

-- "Meus agendamentos": o cliente informa o WhatsApp e vê só os horários futuros dele.
create or replace function my_appointments(p_slug text, p_phone text) returns json language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', a.id, 'day', a.day, 'start_t', a.start_t, 'service', sv.name, 'pro', pr.name) order by a.day, a.start_t), '[]')
  from appointments a join salons s on s.id = a.salon_id left join services sv on sv.id = a.service_id join pros pr on pr.id = a.pro_id
  where s.slug = p_slug and a.phone = regexp_replace(p_phone, '\D', '', 'g') and a.status = 'confirmado' and a.day >= local_today()
$$;

create or replace function cancel_appointment(p_id uuid, p_phone text) returns boolean language sql security definer set search_path = public as $$
  update appointments set status = 'cancelado', cancel_by = 'cliente'
  where id = p_id and phone = regexp_replace(p_phone, '\D', '', 'g') and status = 'confirmado' and day >= local_today()
  returning true
$$;

grant execute on function is_admin() to authenticated;
grant execute on function public_salon(text), book(text, uuid, uuid, date, time, text, text), my_appointments(text, text), cancel_appointment(uuid, text) to anon, authenticated;

-- ---------- seu acesso de administrador ----------
-- Troque pelo e-mail que você usa para entrar no painel e rode de novo só esta linha, se precisar.
insert into admins (email) values (lower('SEU-EMAIL@exemplo.com')) on conflict do nothing;
