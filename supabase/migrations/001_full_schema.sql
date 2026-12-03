-- DAM (Diálisis Aguda Móvil) — Esquema completo para Supabase (PostgreSQL 17)
-- Extiende poc/schema.sql para producción sobre Supabase Auth + Storage + Realtime.

create extension if not exists btree_gist;

-- ---------------------------------------------------------------------------
-- 1. Tablas del dominio
-- ---------------------------------------------------------------------------

create table if not exists institutions (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  address       text not null default '',
  contact_phone text,
  created_at    timestamptz not null default now()
);

create table if not exists profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  full_name      text not null,
  email          text not null unique,
  role           text not null check (role in ('MEDICO', 'ADMIN_DAM', 'ENFERMERO')),
  institution_id uuid references institutions(id),
  active         boolean not null default true,
  created_at     timestamptz not null default now(),

  check (role <> 'MEDICO' or institution_id is not null)
);

create table if not exists machines (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  model      text not null default '',
  status     text not null default 'DISPONIBLE' check (status in ('DISPONIBLE', 'EN_MANTENCION')),
  created_at timestamptz not null default now()
);

create table if not exists therapies (
  id              uuid primary key default gen_random_uuid(),
  institution_id  uuid not null references institutions(id),
  requested_by    uuid not null references profiles(id),
  nurse_id        uuid references profiles(id),
  machine_id      uuid references machines(id),
  patient_name    text not null default '',
  patient_ref     text not null default '',
  modality        text not null default 'HEMODIALISIS'
                    check (modality in ('HEMODIALISIS', 'SLED', 'ULTRAFILTRACION', 'HEMODIAFILTRACION')),
  duration_hours  numeric(4,1) not null default 2 check (duration_hours > 0 and duration_hours <= 12),
  clinical_notes  text not null default '',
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
  updated_at      timestamptz not null default now(),

  check (window_end > window_start),
  check (scheduled_end is null or scheduled_end > scheduled_start),
  check (status not in ('ASIGNADA', 'EN_CAMINO', 'EN_CURSO') or (
           nurse_id is not null and machine_id is not null
           and scheduled_start is not null and scheduled_end is not null))
);

create table if not exists attachments (
  id           uuid primary key default gen_random_uuid(),
  therapy_id   uuid not null references therapies(id) on delete cascade,
  uploaded_by  uuid not null references profiles(id),
  file_name    text not null,
  storage_path text not null unique,
  mime_type    text not null check (mime_type in ('application/pdf', 'image/png', 'image/jpeg')),
  size_bytes   int not null check (size_bytes > 0 and size_bytes <= 5242880),
  created_at   timestamptz not null default now()
);

create table if not exists therapy_events (
  id          uuid primary key default gen_random_uuid(),
  therapy_id  uuid not null references therapies(id) on delete cascade,
  actor_id    uuid not null references profiles(id),
  event_type  text not null check (event_type in ('STATUS_CHANGE', 'ASSIGNMENT', 'COMMENT', 'ATTACHMENT')),
  from_status text,
  to_status   text,
  comment     text,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Exclusion constraints temporales (sin solapamiento de enfermero/máquina)
-- ---------------------------------------------------------------------------

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'therapies_no_nurse_overlap') then
    alter table therapies add constraint therapies_no_nurse_overlap
      exclude using gist (
        nurse_id with =,
        tstzrange(scheduled_start, scheduled_end, '[)') with &&
      ) where (status in ('ASIGNADA', 'EN_CAMINO', 'EN_CURSO'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'therapies_no_machine_overlap') then
    alter table therapies add constraint therapies_no_machine_overlap
      exclude using gist (
        machine_id with =,
        tstzrange(scheduled_start, scheduled_end, '[)') with &&
      ) where (status in ('ASIGNADA', 'EN_CAMINO', 'EN_CURSO'));
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Helpers de identidad y Row Level Security (RLS)
-- ---------------------------------------------------------------------------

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
alter table attachments     enable row level security;
alter table therapy_events  enable row level security;

drop policy if exists institutions_select on institutions;
create policy institutions_select on institutions for select to authenticated
  using (app_role() = 'ADMIN_DAM' or id = app_institution_id());

drop policy if exists profiles_select on profiles;
create policy profiles_select on profiles for select to authenticated
  using (
    id = auth.uid()
    or app_role() = 'ADMIN_DAM'
    or exists (
      select 1 from therapies t
       where t.nurse_id = profiles.id
         and t.institution_id = app_institution_id()
    )
    or exists (
      select 1 from therapies t
       where t.requested_by = profiles.id
         and t.nurse_id = auth.uid()
    )
  );

drop policy if exists machines_select on machines;
create policy machines_select on machines for select to authenticated
  using (
    app_role() = 'ADMIN_DAM'
    or exists (
      select 1 from therapies t
       where t.machine_id = machines.id
         and (t.nurse_id = auth.uid() or t.institution_id = app_institution_id())
    )
  );

drop policy if exists therapies_select on therapies;
create policy therapies_select on therapies for select to authenticated using (
  case app_role()
    when 'ADMIN_DAM' then true
    when 'MEDICO'    then institution_id = app_institution_id()
    when 'ENFERMERO' then nurse_id = auth.uid()
    else false
  end
);

drop policy if exists attachments_select on attachments;
create policy attachments_select on attachments for select to authenticated
  using (exists (select 1 from therapies t where t.id = therapy_id));

drop policy if exists events_select on therapy_events;
create policy events_select on therapy_events for select to authenticated
  using (exists (select 1 from therapies t where t.id = therapy_id));

-- Nota: No se crean políticas INSERT/UPDATE/DELETE para `authenticated` en
-- `therapies`, `attachments` ni `therapy_events`. Toda escritura pasa por RPCs.

-- ---------------------------------------------------------------------------
-- 4. Bucket privado `exams` en Supabase Storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'exams',
  'exams',
  false,
  5242880,
  array['application/pdf', 'image/png', 'image/jpeg']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists exams_storage_select on storage.objects;
create policy exams_storage_select on storage.objects for select to authenticated
  using (
    bucket_id = 'exams'
    and exists (
      select 1 from therapies t
       where t.id::text = (storage.foldername(name))[1]
         and (
           app_role() = 'ADMIN_DAM'
           or (app_role() = 'MEDICO' and t.institution_id = app_institution_id())
           or (app_role() = 'ENFERMERO' and t.nurse_id = auth.uid())
         )
    )
  );

drop policy if exists exams_storage_insert on storage.objects;
create policy exams_storage_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'exams'
    and app_role() = 'MEDICO'
    and exists (
      select 1 from therapies t
       where t.id::text = (storage.foldername(name))[1]
         and t.institution_id = app_institution_id()
         and t.status in ('SOLICITADA', 'ASIGNADA')
    )
  );

-- ---------------------------------------------------------------------------
-- 5. Funciones RPC transaccionales (reglas de negocio en backend)
-- ---------------------------------------------------------------------------

create or replace function create_therapy(
  p_patient_name   text,
  p_patient_ref    text,
  p_modality       text,
  p_priority       text,
  p_duration_hours numeric,
  p_window_start   timestamptz,
  p_window_end     timestamptz,
  p_clinical_notes text default ''
) returns uuid
  language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if app_role() is distinct from 'MEDICO' or app_institution_id() is null then
    raise exception 'DAM_FORBIDDEN';
  end if;
  if p_window_end <= p_window_start then
    raise exception 'DAM_INVALID_TIME_RANGE';
  end if;

  insert into therapies (
    institution_id, requested_by, patient_name, patient_ref,
    modality, priority, duration_hours, window_start, window_end, clinical_notes
  )
  values (
    app_institution_id(), auth.uid(), trim(p_patient_name), trim(p_patient_ref),
    p_modality, p_priority, p_duration_hours, p_window_start, p_window_end, coalesce(trim(p_clinical_notes), '')
  )
  returning id into v_id;

  insert into therapy_events (therapy_id, actor_id, event_type, to_status, comment)
  values (v_id, auth.uid(), 'STATUS_CHANGE', 'SOLICITADA', 'Solicitud creada por médico tratante.');

  return v_id;
end $$;

create or replace function update_therapy(
  p_id               uuid,
  p_patient_name     text,
  p_patient_ref      text,
  p_modality         text,
  p_priority         text,
  p_duration_hours   numeric,
  p_window_start     timestamptz,
  p_window_end       timestamptz,
  p_clinical_notes   text,
  p_expected_version int
) returns void
  language plpgsql security definer set search_path = public as $$
declare t therapies;
begin
  if app_role() is distinct from 'MEDICO' then raise exception 'DAM_FORBIDDEN'; end if;

  select * into t from therapies where id = p_id for update;
  if not found then raise exception 'DAM_NOT_FOUND'; end if;
  if t.institution_id is distinct from app_institution_id() then raise exception 'DAM_FORBIDDEN'; end if;
  if t.status <> 'SOLICITADA' then raise exception 'DAM_EDIT_LOCKED'; end if;
  if t.version <> p_expected_version then raise exception 'DAM_STALE_VERSION'; end if;
  if p_window_end <= p_window_start then raise exception 'DAM_INVALID_TIME_RANGE'; end if;

  update therapies
     set patient_name = trim(p_patient_name),
         patient_ref = trim(p_patient_ref),
         modality = p_modality,
         priority = p_priority,
         duration_hours = p_duration_hours,
         window_start = p_window_start,
         window_end = p_window_end,
         clinical_notes = coalesce(trim(p_clinical_notes), ''),
         version = version + 1,
         updated_at = now()
   where id = p_id;

  insert into therapy_events (therapy_id, actor_id, event_type, from_status, to_status, comment)
  values (p_id, auth.uid(), 'COMMENT', t.status, t.status, 'Orden médica actualizada antes de la asignación.');
end $$;

create or replace function assign_therapy(
  p_id               uuid,
  p_nurse            uuid,
  p_machine          uuid,
  p_start            timestamptz,
  p_end              timestamptz,
  p_expected_version int
) returns void
  language plpgsql security definer set search_path = public as $$
declare
  t            therapies;
  v_constraint text;
  v_k1         bigint;
  v_k2         bigint;
begin
  if app_role() is distinct from 'ADMIN_DAM' then raise exception 'DAM_FORBIDDEN'; end if;
  if p_end <= p_start then raise exception 'DAM_INVALID_TIME_RANGE'; end if;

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
       set nurse_id = p_nurse,
           machine_id = p_machine,
           scheduled_start = p_start,
           scheduled_end = p_end,
           status = 'ASIGNADA',
           version = version + 1,
           updated_at = now()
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

create or replace function reject_therapy(p_id uuid, p_reason text) returns void
  language plpgsql security definer set search_path = public as $$
declare t therapies;
begin
  if app_role() is distinct from 'ADMIN_DAM' then raise exception 'DAM_FORBIDDEN'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'DAM_REASON_REQUIRED'; end if;

  select * into t from therapies where id = p_id for update;
  if not found then raise exception 'DAM_NOT_FOUND'; end if;
  if t.status <> 'SOLICITADA' then raise exception 'DAM_INVALID_TRANSITION'; end if;

  update therapies
     set status = 'RECHAZADA', version = version + 1, updated_at = now()
   where id = p_id;

  insert into therapy_events (therapy_id, actor_id, event_type, from_status, to_status, comment)
  values (p_id, auth.uid(), 'STATUS_CHANGE', 'SOLICITADA', 'RECHAZADA', trim(p_reason));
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

  update therapies
     set status = 'CANCELADA', version = version + 1, updated_at = now()
   where id = p_id;

  insert into therapy_events (therapy_id, actor_id, event_type, from_status, to_status, comment)
  values (p_id, auth.uid(), 'STATUS_CHANGE', t.status, 'CANCELADA', trim(p_reason));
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

  update therapies
     set status = v_next, version = version + 1, updated_at = now()
   where id = p_id;

  insert into therapy_events (therapy_id, actor_id, event_type, from_status, to_status, comment)
  values (p_id, auth.uid(), 'STATUS_CHANGE', t.status, v_next, nullif(trim(coalesce(p_comment, '')), ''));
end $$;

create or replace function add_therapy_comment(p_id uuid, p_comment text) returns void
  language plpgsql security definer set search_path = public as $$
declare t therapies;
begin
  if app_role() is distinct from 'ENFERMERO' then raise exception 'DAM_FORBIDDEN'; end if;
  if coalesce(trim(p_comment), '') = '' then raise exception 'DAM_COMMENT_REQUIRED'; end if;

  select * into t from therapies where id = p_id for update;
  if not found then raise exception 'DAM_NOT_FOUND'; end if;
  if t.nurse_id is distinct from auth.uid() then raise exception 'DAM_FORBIDDEN'; end if;
  if t.status not in ('ASIGNADA', 'EN_CAMINO', 'EN_CURSO', 'FINALIZADA') then
    raise exception 'DAM_INVALID_TRANSITION';
  end if;

  update therapies set updated_at = now() where id = p_id;
  insert into therapy_events (therapy_id, actor_id, event_type, from_status, to_status, comment)
  values (p_id, auth.uid(), 'COMMENT', t.status, t.status, trim(p_comment));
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

  update therapies
     set status = 'CONFIRMADA',
         closing_comment = trim(p_comment),
         version = version + 1,
         updated_at = now()
   where id = p_id;

  insert into therapy_events (therapy_id, actor_id, event_type, from_status, to_status, comment)
  values (p_id, auth.uid(), 'STATUS_CHANGE', 'FINALIZADA', 'CONFIRMADA', trim(p_comment));
end $$;

create or replace function register_attachment(
  p_therapy_id   uuid,
  p_file_name    text,
  p_storage_path text,
  p_mime_type    text,
  p_size_bytes   int
) returns uuid
  language plpgsql security definer set search_path = public as $$
declare
  t    therapies;
  v_id uuid;
begin
  if app_role() is distinct from 'MEDICO' then raise exception 'DAM_FORBIDDEN'; end if;

  select * into t from therapies where id = p_therapy_id for update;
  if not found then raise exception 'DAM_NOT_FOUND'; end if;
  if t.institution_id is distinct from app_institution_id() then raise exception 'DAM_FORBIDDEN'; end if;
  if t.status not in ('SOLICITADA', 'ASIGNADA') then raise exception 'DAM_EDIT_LOCKED'; end if;

  if p_mime_type not in ('application/pdf', 'image/png', 'image/jpeg') then
    raise exception 'DAM_INVALID_FILE_TYPE';
  end if;
  if p_size_bytes <= 0 or p_size_bytes > 5242880 then
    raise exception 'DAM_FILE_TOO_LARGE';
  end if;

  insert into attachments (therapy_id, uploaded_by, file_name, storage_path, mime_type, size_bytes)
  values (p_therapy_id, auth.uid(), trim(p_file_name), p_storage_path, p_mime_type, p_size_bytes)
  returning id into v_id;

  insert into therapy_events (therapy_id, actor_id, event_type, from_status, to_status, comment)
  values (p_therapy_id, auth.uid(), 'ATTACHMENT', t.status, t.status, 'Examen adjunto: ' || trim(p_file_name));

  return v_id;
end $$;
