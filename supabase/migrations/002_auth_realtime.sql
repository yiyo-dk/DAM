-- DAM — Ajustes para Auth, Realtime y visibilidad por rol.

-- 1. El enfermero ve la institución de las terapias que tiene asignadas.
drop policy if exists institutions_select on institutions;
create policy institutions_select on institutions for select to authenticated
  using (
    app_role() = 'ADMIN_DAM'
    or id = app_institution_id()
    or exists (
      select 1 from therapies t
       where t.institution_id = institutions.id
         and t.nurse_id = auth.uid()
    )
  );

-- 2. Se ven los nombres de quienes actuaron en eventos de terapias visibles.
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
    or exists (
      select 1 from therapy_events e
       where e.actor_id = profiles.id
    )
  );

-- 3. Realtime: las tablas que el cliente escucha.
do $$
declare
  v_table text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach v_table in array array['therapies', 'therapy_events', 'machines'] loop
      if not exists (
        select 1 from pg_publication_tables
         where pubname = 'supabase_realtime'
           and schemaname = 'public'
           and tablename = v_table
      ) then
        execute format('alter publication supabase_realtime add table public.%I', v_table);
      end if;
    end loop;
  end if;
end $$;

-- 4. Solo usuarios autenticados pueden ejecutar las funciones del esquema.
do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as sig
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and not exists (
         select 1 from pg_depend d
          where d.objid = p.oid and d.deptype = 'e'
       )
  loop
    execute format('revoke execute on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;
