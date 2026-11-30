-- DAM (Diálisis Aguda Móvil) — Datos semilla idempotentes
-- Ejecutar después de 001_full_schema.sql y de crear los usuarios demo en Supabase Auth.
--
-- Cuentas demo esperadas en auth.users (con estos UUIDs o adaptando los UUIDs al proyecto):
--   00000000-0000-0000-0000-000000000201 -> admin@dam.cl               (ADMIN_DAM)
--   00000000-0000-0000-0000-000000000202 -> camila.soto@santamaria.cl  (MEDICO, Inst A)
--   00000000-0000-0000-0000-000000000203 -> matias.paredes@hlaflorida.cl (MEDICO, Inst B)
--   00000000-0000-0000-0000-000000000301 -> ana.lopez@dam.cl           (ENFERMERO)
--   00000000-0000-0000-0000-000000000302 -> carlos.vera@dam.cl         (ENFERMERO)
--   00000000-0000-0000-0000-000000000303 -> valentina.munoz@dam.cl     (ENFERMERO)

insert into institutions (id, name, address, contact_phone) values
  ('00000000-0000-0000-0000-000000000101', 'Clínica Santa María — Providencia', 'Av. Santa María 0500, Providencia', '+56 2 2913 0000'),
  ('00000000-0000-0000-0000-000000000102', 'Hospital Dra. Eloísa Díaz — La Florida', 'Froilán Roa 6542, La Florida', '+56 2 2612 1000'),
  ('00000000-0000-0000-0000-000000000103', 'Clínica Cordillera — Las Condes', 'Av. Alejandro Fleming 7885, Las Condes', '+56 2 2870 9000')
on conflict (id) do nothing;

insert into machines (id, code, model, status) values
  ('00000000-0000-0000-0000-000000000401', 'M-01', 'Nipro Surdial X', 'DISPONIBLE'),
  ('00000000-0000-0000-0000-000000000402', 'M-02', 'Fresenius 5008S', 'DISPONIBLE'),
  ('00000000-0000-0000-0000-000000000403', 'M-03', 'Nipro Surdial X', 'DISPONIBLE'),
  ('00000000-0000-0000-0000-000000000404', 'M-04', 'B. Braun Dialog+', 'EN_MANTENCION')
on conflict (id) do nothing;

-- Nota: Descomentar o ejecutar una vez creados los 6 usuarios en auth.users:
-- insert into profiles (id, full_name, email, role, institution_id, active) values
--   ('00000000-0000-0000-0000-000000000201', 'Coordinación DAM', 'admin@dam.cl', 'ADMIN_DAM', null, true),
--   ('00000000-0000-0000-0000-000000000202', 'Dra. Camila Soto', 'camila.soto@santamaria.cl', 'MEDICO', '00000000-0000-0000-0000-000000000101', true),
--   ('00000000-0000-0000-0000-000000000203', 'Dr. Matías Paredes', 'matias.paredes@hlaflorida.cl', 'MEDICO', '00000000-0000-0000-0000-000000000102', true),
--   ('00000000-0000-0000-0000-000000000301', 'Ana López', 'ana.lopez@dam.cl', 'ENFERMERO', null, true),
--   ('00000000-0000-0000-0000-000000000302', 'Carlos Vera', 'carlos.vera@dam.cl', 'ENFERMERO', null, true),
--   ('00000000-0000-0000-0000-000000000303', 'Valentina Muñoz', 'valentina.munoz@dam.cl', 'ENFERMERO', null, true)
-- on conflict (id) do nothing;
