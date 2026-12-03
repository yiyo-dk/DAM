import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const url = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey || !serviceKey) {
  console.error(
    'Faltan variables: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY.\n' +
      'Uso: SUPABASE_SERVICE_ROLE_KEY=<llave> node --env-file=.env scripts/seed-demo-users.mjs',
  );
  process.exit(1);
}

const { password, accounts } = JSON.parse(
  readFileSync(new URL('../src/data/demoAccounts.json', import.meta.url), 'utf8'),
);

const institutions = [
  ['00000000-0000-0000-0000-000000000101', 'Clínica Santa María — Providencia', 'Av. Santa María 0500, Providencia', '+56 2 2913 0000'],
  ['00000000-0000-0000-0000-000000000102', 'Hospital Dra. Eloísa Díaz — La Florida', 'Froilán Roa 6542, La Florida', '+56 2 2612 1000'],
  ['00000000-0000-0000-0000-000000000103', 'Clínica Cordillera — Las Condes', 'Av. Alejandro Fleming 7885, Las Condes', '+56 2 2870 9000'],
].map(([id, name, address, contact_phone]) => ({ id, name, address, contact_phone }));

const machines = [
  ['00000000-0000-0000-0000-000000000401', 'M-01', 'Nipro Surdial X', 'DISPONIBLE'],
  ['00000000-0000-0000-0000-000000000402', 'M-02', 'Fresenius 5008S', 'DISPONIBLE'],
  ['00000000-0000-0000-0000-000000000403', 'M-03', 'Nipro Surdial X', 'DISPONIBLE'],
  ['00000000-0000-0000-0000-000000000404', 'M-04', 'B. Braun Dialog+', 'EN_MANTENCION'],
].map(([id, code, model, status]) => ({ id, code, model, status }));

const authOptions = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, serviceKey, authOptions);

function fail(step, error) {
  console.error(`\nError en "${step}": ${error?.message ?? error}`);
  process.exit(1);
}

async function findUserIdByEmail(email) {
  for (let page = 1; page < 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) fail('listar usuarios', error);
    const found = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (found) return found.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensureUser(account) {
  const { data, error } = await admin.auth.admin.createUser({
    email: account.email,
    password,
    email_confirm: true,
  });

  if (!error) return data.user.id;

  const exists = error.code === 'email_exists' || /already|registered/i.test(error.message);
  if (!exists) fail(`crear ${account.email}`, error);

  const id = await findUserIdByEmail(account.email);
  if (!id) fail(`buscar ${account.email}`, 'el usuario existe pero no se pudo encontrar');
  const { error: updateError } = await admin.auth.admin.updateUserById(id, {
    password,
    email_confirm: true,
  });
  if (updateError) fail(`actualizar ${account.email}`, updateError);
  return id;
}

async function clientFor(email) {
  const client = createClient(url, anonKey, authOptions);
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) fail(`iniciar sesión como ${email}`, error);
  return client;
}

async function rpc(client, name, args) {
  const { data, error } = await client.rpc(name, args);
  if (error) fail(`RPC ${name}`, error);
  return data;
}

console.log('1/4 Instituciones y máquinas…');
{
  const a = await admin.from('institutions').upsert(institutions, { onConflict: 'id' });
  if (a.error) fail('instituciones', a.error);
  const b = await admin.from('machines').upsert(machines, { onConflict: 'id' });
  if (b.error) fail('máquinas', b.error);
}

console.log('2/4 Usuarios y perfiles…');
const idByEmail = {};
for (const account of accounts) {
  const id = await ensureUser(account);
  idByEmail[account.email] = id;
  const { error } = await admin.from('profiles').upsert(
    {
      id,
      full_name: account.fullName,
      email: account.email,
      role: account.role,
      institution_id: account.institutionId,
      active: true,
    },
    { onConflict: 'id' },
  );
  if (error) fail(`perfil de ${account.email}`, error);
  console.log(`   ✓ ${account.role.padEnd(9)} ${account.email}`);
}

console.log('3/4 Terapias de ejemplo…');
const { data: existingRows, error: existingError } = await admin
  .from('therapies')
  .select('patient_ref');
if (existingError) fail('leer terapias', existingError);
const existingRefs = new Set(existingRows.map((row) => row.patient_ref));

const day = new Date();
day.setDate(day.getDate() + 1);
const at = (hour) => {
  const d = new Date(day);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

const emails = {
  admin: 'admin@dam.cl',
  camila: 'camila.soto@santamaria.cl',
  matias: 'matias.paredes@hlaflorida.cl',
  ana: 'ana.lopez@dam.cl',
  carlos: 'carlos.vera@dam.cl',
  valentina: 'valentina.munoz@dam.cl',
};

const clients = {};
for (const [key, email] of Object.entries(emails)) {
  clients[key] = await clientFor(email);
}

const closing = 'Sesión completada sin incidentes. Paciente estable al término.';

const specs = [
  { doctor: 'camila', patient: 'Rosa Muñoz', ref: 'HC-20418', modality: 'HEMODIALISIS', priority: 'URGENTE', hours: 3, notes: 'Insuficiencia renal aguda, requiere sesión prioritaria.', assign: ['ana', 0, 9, 12], advance: 3 },
  { doctor: 'camila', patient: 'Jorge Pino', ref: 'HC-20977', modality: 'SLED', priority: 'ALTA', hours: 4, notes: 'Paciente en UCI, hemodinamia inestable.' },
  { doctor: 'camila', patient: 'Elena Castro', ref: 'HC-21103', modality: 'ULTRAFILTRACION', priority: 'NORMAL', hours: 2, notes: 'Sobrecarga de volumen.' },
  { doctor: 'matias', patient: 'Luis Araya', ref: 'HE-5530', modality: 'HEMODIALISIS', priority: 'URGENTE', hours: 2, notes: 'Hiperkalemia refractaria.', assign: ['carlos', 1, 10, 12] },
  { doctor: 'matias', patient: 'Marta Silva', ref: 'HE-5612', modality: 'HEMODIAFILTRACION', priority: 'NORMAL', hours: 3, notes: 'Control programado.' },
  { doctor: 'camila', patient: 'Pedro Soto', ref: 'HC-21240', modality: 'HEMODIALISIS', priority: 'ALTA', hours: 2, notes: 'Retención hídrica posterior a cirugía.', assign: ['ana', 0, 14, 16] },
  { doctor: 'camila', patient: 'Carmen Rojas', ref: 'HC-21301', modality: 'HEMODIALISIS', priority: 'NORMAL', hours: 2, notes: 'Sesión de mantención.', assign: ['valentina', 2, 9, 11], advance: 1 },
  { doctor: 'matias', patient: 'Andrés Lagos', ref: 'HE-5701', modality: 'SLED', priority: 'URGENTE', hours: 3, notes: 'Shock séptico con falla renal.', assign: ['carlos', 1, 13, 16], advance: 2 },
  { doctor: 'camila', patient: 'Sofía Vega', ref: 'HC-21388', modality: 'ULTRAFILTRACION', priority: 'NORMAL', hours: 2, notes: 'Insuficiencia cardíaca descompensada.', assign: ['valentina', 2, 12, 14], advance: 3, confirm: 'Reporte revisado. Terapia conforme.' },
  { doctor: 'matias', patient: 'Tomás Reyes', ref: 'HE-5744', modality: 'HEMODIALISIS', priority: 'NORMAL', hours: 2, notes: 'Solicitud fuera de horario.', reject: 'Sin disponibilidad de equipo en la ventana solicitada.' },
  { doctor: 'camila', patient: 'Gloria Pinto', ref: 'HC-21412', modality: 'HEMODIALISIS', priority: 'ALTA', hours: 2, notes: 'Evaluación pendiente.', cancel: 'Paciente trasladado a otro centro.' },
  { doctor: 'matias', patient: 'Hugo Fuentes', ref: 'HE-5790', modality: 'HEMODIALISIS', priority: 'URGENTE', hours: 2, notes: 'Acidosis metabólica severa.' },
  { doctor: 'camila', patient: 'Isabel Mora', ref: 'HC-21455', modality: 'HEMODIAFILTRACION', priority: 'ALTA', hours: 3, notes: 'Intoxicación con compromiso renal.' },
  { doctor: 'matias', patient: 'Raúl Ortiz', ref: 'HE-5802', modality: 'SLED', priority: 'NORMAL', hours: 4, notes: 'Paciente crónico agudizado.' },
];

let created = 0;
for (const spec of specs) {
  if (existingRefs.has(spec.ref)) continue;

  const id = await rpc(clients[spec.doctor], 'create_therapy', {
    p_patient_name: spec.patient,
    p_patient_ref: spec.ref,
    p_modality: spec.modality,
    p_priority: spec.priority,
    p_duration_hours: spec.hours,
    p_window_start: at(8),
    p_window_end: at(18),
    p_clinical_notes: spec.notes,
  });

  if (spec.assign) {
    const [nurse, machineIndex, from, to] = spec.assign;
    await rpc(clients.admin, 'assign_therapy', {
      p_id: id,
      p_nurse: idByEmail[emails[nurse]],
      p_machine: machines[machineIndex].id,
      p_start: at(from),
      p_end: at(to),
      p_expected_version: 1,
    });
    for (let step = 1; step <= (spec.advance ?? 0); step++) {
      await rpc(clients[spec.assign[0]], 'advance_therapy', {
        p_id: id,
        p_comment: step === 3 ? closing : null,
      });
    }
  }
  if (spec.confirm) {
    await rpc(clients[spec.doctor], 'confirm_therapy', { p_id: id, p_comment: spec.confirm });
  }
  if (spec.reject) {
    await rpc(clients.admin, 'reject_therapy', { p_id: id, p_reason: spec.reject });
  }
  if (spec.cancel) {
    await rpc(clients[spec.doctor], 'cancel_therapy', { p_id: id, p_reason: spec.cancel });
  }

  created++;
  console.log(`   ✓ ${spec.ref} ${spec.patient}`);
}
console.log(
  created === 0
    ? '   Las terapias de ejemplo ya existían.'
    : `   ${created} terapias nuevas.`,
);

console.log('4/4 Listo.\n');
console.log(`Contraseña de todas las cuentas demo: ${password}`);
