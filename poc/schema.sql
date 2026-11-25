create extension if not exists btree_gist;

create schema if not exists auth;
create or replace function auth.uid() returns uuid
  language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

do $$ begin
  if not exists (select from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
end $$;

drop table if exists therapy_events, therapies, machines, profiles, institutions cascade;

create table institutions (
  id   uuid primary key default gen_random_uuid(),
  name text not null
);

create table profiles (
  id             uuid primary key,
  full_name      text not null,
  role           text not null check (role in ('MEDICO', 'ADMIN_DAM', 'ENFERMERO')),
  institution_id uuid references institutions(id),
  active         boolean not null default true
);

create table machines (
  id     uuid primary key default gen_random_uuid(),
  code   text not null unique,
  status text not null default 'DISPONIBLE' check (status in ('DISPONIBLE', 'EN_MANTENCION'))
);

create table therapies (
  id              uuid primary key default gen_random_uuid(),
  institution_id  uuid not null references institutions(id),
  requested_by    uuid not null references profiles(id),
  nurse_id        uuid references profiles(id),
  machine_id      uuid references machines(id),
  status          text not null default 'SOLICITADA' check (status in (
                    'SOLICITADA', 'ASIGNADA', 'EN_CAMINO', 'EN_CURSO',
                    'FINALIZADA', 'CONFIRMADA', 'RECHAZADA', 'CANCELADA')),
  priority        text not null default 'NORMAL' check (priority in ('URGENTE', 'ALTA', 'NORMAL')),
  window_start    timestamptz not null,
  window_end      timestamptz not null,
  scheduled_start timestamptz,
  scheduled_end   timestamptz,
  closing_comment text,
  version         int not null default 1,
  created_at      timestamptz not null default now(),

  check (window_end > window_start),
  check (scheduled_end is null or scheduled_end > scheduled_start),
  check (status not in ('ASIGNADA', 'EN_CAMINO', 'EN_CURSO') or (
           nurse_id is not null and machine_id is not null
           and scheduled_start is not null and scheduled_end is not null))
);

create table therapy_events (
  id          uuid primary key default gen_random_uuid(),
  therapy_id  uuid not null references therapies(id),
  actor_id    uuid not null references profiles(id),
  event_type  text not null,
  from_status text,
  to_status   text,
  comment     text,
  created_at  timestamptz not null default now()
);

alter table therapies add constraint therapies_no_nurse_overlap
  exclude using gist (
    nurse_id with =,
    tstzrange(scheduled_start, scheduled_end, '[)') with &&
  ) where (status in ('ASIGNADA', 'EN_CAMINO', 'EN_CURSO'));

alter table therapies add constraint therapies_no_machine_overlap
  exclude using gist (
    machine_id with =,
    tstzrange(scheduled_start, scheduled_end, '[)') with &&
  ) where (status in ('ASIGNADA', 'EN_CAMINO', 'EN_CURSO'));

create or replace function app_role() returns text
  language sql stable security definer set search_path = public as
  $$ select role from profiles where id = auth.uid() $$;

create or replace function app_institution_id() returns uuid
  language sql stable security definer set search_path = public as
  $$ select institution_id from profiles where id = auth.uid() $$;

alter table institutions    enable row level security;
alter table profiles        enable row level security;
alter table machines        enable row level security;
alter table therapies       enable row level security;
alter table therapy_events  enable row level security;

create policy profiles_select on profiles for select to authenticated
  using (id = auth.uid() or app_role() = 'ADMIN_DAM');

create policy machines_select on machines for select to authenticated
  using (app_role() = 'ADMIN_DAM');

create policy therapies_select on therapies for select to authenticated using (
  case app_role()
    when 'ADMIN_DAM' then true
    when 'MEDICO'    then institution_id = app_institution_id()
    when 'ENFERMERO' then nurse_id = auth.uid()
    else false
  end
);

create policy events_select on therapy_events for select to authenticated
  using (exists (select 1 from therapies t where t.id = therapy_id));

grant usage on schema public, auth to authenticated;
grant all on all tables in schema public to authenticated;

create or replace function create_therapy(
  p_window_start timestamptz, p_window_end timestamptz, p_priority text default 'NORMAL'
) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if app_role() is distinct from 'MEDICO' then raise exception 'DAM_FORBIDDEN'; end if;

  insert into therapies (institution_id, requested_by, priority, window_start, window_end)
  values (app_institution_id(), auth.uid(), p_priority, p_window_start, p_window_end)
  returning id into v_id;

  insert into therapy_events (therapy_id, actor_id, event_type, to_status)
  values (v_id, auth.uid(), 'STATUS_CHANGE', 'SOLICITADA');
  return v_id;
end $$;

create or replace function assign_therapy(
  p_id uuid, p_nurse uuid, p_machine uuid,
  p_start timestamptz, p_end timestamptz, p_expected_version int
) returns void
  language plpgsql security definer set search_path = public as $$
declare
  t            therapies;
  v_constraint text;
  v_k1         bigint;
  v_k2         bigint;
begin
  if app_role() is distinct from 'ADMIN_DAM' then raise exception 'DAM_FORBIDDEN'; end if;

  select * into t from therapies where id = p_id for update;
  if not found then raise exception 'DAM_NOT_FOUND'; end if;
  if t.status not in ('SOLICITADA', 'ASIGNADA') then raise exception 'DAM_INVALID_TRANSITION'; end if;
  if t.version <> p_expected_version then raise exception 'DAM_STALE_VERSION'; end if;

  if not exists (select 1 from machines where id = p_machine and status = 'DISPONIBLE') then
    raise exception 'DAM_MACHINE_UNAVAILABLE';
  end if;
  if not exists (select 1 from profiles where id = p_nurse and role = 'ENFERMERO' and active) then
    raise exception 'DAM_INVALID_NURSE';
  end if;

  v_k1 := hashtextextended('nurse:' || p_nurse, 0);
  v_k2 := hashtextextended('machine:' || p_machine, 0);
  perform pg_advisory_xact_lock(least(v_k1, v_k2));
  perform pg_advisory_xact_lock(greatest(v_k1, v_k2));

  begin
    update therapies
       set nurse_id = p_nurse, machine_id = p_machine,
           scheduled_start = p_start, scheduled_end = p_end,
           status = 'ASIGNADA', version = version + 1
     where id = p_id;
  exception when exclusion_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'therapies_no_nurse_overlap' then
      raise exception 'DAM_OVERLAP_NURSE';
    else
      raise exception 'DAM_OVERLAP_MACHINE';
    end if;
  end;

  insert into therapy_events (therapy_id, actor_id, event_type, from_status, to_status)
  values (p_id, auth.uid(), 'ASSIGNMENT', t.status, 'ASIGNADA');
end $$;

create or replace function cancel_therapy(p_id uuid, p_reason text) returns void
  language plpgsql security definer set search_path = public as $$
declare t therapies;
begin
  if app_role() not in ('MEDICO', 'ADMIN_DAM') then raise exception 'DAM_FORBIDDEN'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'DAM_REASON_REQUIRED'; end if;

  select * into t from therapies where id = p_id for update;
  if not found then raise exception 'DAM_NOT_FOUND'; end if;
  if app_role() = 'MEDICO' and t.institution_id is distinct from app_institution_id() then
    raise exception 'DAM_FORBIDDEN';
  end if;

  if not (t.status in ('SOLICITADA', 'ASIGNADA')
          or (t.status = 'EN_CAMINO' and app_role() = 'ADMIN_DAM')) then
    raise exception 'DAM_INVALID_TRANSITION';
  end if;

  update therapies set status = 'CANCELADA', version = version + 1 where id = p_id;
  insert into therapy_events (therapy_id, actor_id, event_type, from_status, to_status, comment)
  values (p_id, auth.uid(), 'STATUS_CHANGE', t.status, 'CANCELADA', p_reason);
end $$;

create or replace function advance_therapy(p_id uuid, p_comment text default null) returns void
  language plpgsql security definer set search_path = public as $$
declare
  t      therapies;
  v_next text;
begin
  if app_role() is distinct from 'ENFERMERO' then raise exception 'DAM_FORBIDDEN'; end if;

  select * into t from therapies where id = p_id for update;
  if not found then raise exception 'DAM_NOT_FOUND'; end if;
  if t.nurse_id is distinct from auth.uid() then raise exception 'DAM_FORBIDDEN'; end if;

  v_next := case t.status
              when 'ASIGNADA'  then 'EN_CAMINO'
              when 'EN_CAMINO' then 'EN_CURSO'
              when 'EN_CURSO'  then 'FINALIZADA'
            end;
  if v_next is null then raise exception 'DAM_INVALID_TRANSITION'; end if;
  if v_next = 'FINALIZADA' and coalesce(trim(p_comment), '') = '' then
    raise exception 'DAM_COMMENT_REQUIRED';
  end if;

  update therapies set status = v_next, version = version + 1 where id = p_id;
  insert into therapy_events (therapy_id, actor_id, event_type, from_status, to_status, comment)
  values (p_id, auth.uid(), 'STATUS_CHANGE', t.status, v_next, p_comment);
end $$;

create or replace function confirm_therapy(p_id uuid, p_comment text) returns void
  language plpgsql security definer set search_path = public as $$
declare t therapies;
begin
  if app_role() is distinct from 'MEDICO' then raise exception 'DAM_FORBIDDEN'; end if;
  if coalesce(trim(p_comment), '') = '' then raise exception 'DAM_COMMENT_REQUIRED'; end if;

  select * into t from therapies where id = p_id for update;
  if not found then raise exception 'DAM_NOT_FOUND'; end if;
  if t.institution_id is distinct from app_institution_id() then raise exception 'DAM_FORBIDDEN'; end if;
  if t.status <> 'FINALIZADA' then raise exception 'DAM_INVALID_TRANSITION'; end if;

  update therapies set status = 'CONFIRMADA', closing_comment = p_comment, version = version + 1
   where id = p_id;
  insert into therapy_events (therapy_id, actor_id, event_type, from_status, to_status, comment)
  values (p_id, auth.uid(), 'STATUS_CHANGE', 'FINALIZADA', 'CONFIRMADA', p_comment);
end $$;
