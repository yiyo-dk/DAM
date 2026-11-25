import { before, after, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL ?? 'postgresql:///dam_poc',
  max: 10,
});

const ID = {
  instA: '00000000-0000-0000-0000-0000000000a1',
  instB: '00000000-0000-0000-0000-0000000000b1',
  medA: '00000000-0000-0000-0000-00000000aaa1',
  medB: '00000000-0000-0000-0000-00000000bbb1',
  admin: '00000000-0000-0000-0000-0000000000ad',
  nurse1: '00000000-0000-0000-0000-000000000e01',
  nurse2: '00000000-0000-0000-0000-000000000e02',
  m1: '00000000-0000-0000-0000-00000000f001',
  m2: '00000000-0000-0000-0000-00000000f002',
  mMaint: '00000000-0000-0000-0000-00000000f099',
};

async function asUser(uid, fn) {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query('set local role authenticated');
    await c.query("select set_config('request.jwt.claim.sub', $1, true)", [uid]);
    const result = await fn(c);
    await c.query('commit');
    return result;
  } catch (err) {
    await c.query('rollback');
    throw err;
  } finally {
    c.release();
  }
}

const block = (n, startHour = 10, hours = 2) => [
  new Date(Date.UTC(2030, 0, 1 + n, startHour)).toISOString(),
  new Date(Date.UTC(2030, 0, 1 + n, startHour + hours)).toISOString(),
];

const createTherapy = (uid = ID.medA, day = 0) =>
  asUser(uid, async (c) => {
    const [s, e] = block(day, 8, 8);
    const r = await c.query('select create_therapy($1, $2, $3) as id', [s, e, 'URGENTE']);
    return r.rows[0].id;
  });

const version = async (id) =>
  (await pool.query('select version from therapies where id = $1', [id])).rows[0].version;

const status = async (id) =>
  (await pool.query('select status from therapies where id = $1', [id])).rows[0].status;

const assignSql = 'select assign_therapy($1,$2,$3,$4,$5,$6)';
const assign = (c, id, nurse, machine, [s, e], v = 1) =>
  c.query(assignSql, [id, nurse, machine, s, e, v]);

const assignAsAdmin = (id, nurse, machine, blk, v = 1) =>
  asUser(ID.admin, (c) => assign(c, id, nurse, machine, blk, v));

const rejectsWith = (code) => (err) => {
  assert.match(err.message, new RegExp(code));
  return true;
};

before(async () => {
  await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  await pool.query(
    `insert into institutions (id, name) values ($1, 'Clínica A'), ($2, 'Clínica B')`,
    [ID.instA, ID.instB],
  );
  await pool.query(
    `insert into profiles (id, full_name, role, institution_id) values
       ($3, 'Médico A',   'MEDICO',    $1),
       ($4, 'Médico B',   'MEDICO',    $2),
       ($5, 'Admin DAM',  'ADMIN_DAM', null),
       ($6, 'Enfermero 1','ENFERMERO', null),
       ($7, 'Enfermero 2','ENFERMERO', null)`,
    [ID.instA, ID.instB, ID.medA, ID.medB, ID.admin, ID.nurse1, ID.nurse2],
  );
  await pool.query(
    `insert into machines (id, code, status) values
       ($1, 'M-1', 'DISPONIBLE'), ($2, 'M-2', 'DISPONIBLE'), ($3, 'M-MANT', 'EN_MANTENCION')`,
    [ID.m1, ID.m2, ID.mMaint],
  );
});

after(() => pool.end());

describe('PoC DAM', () => {
  it('1. mismo enfermero en bloques superpuestos -> DAM_OVERLAP_NURSE', async () => {
    const [t1, t2] = [await createTherapy(), await createTherapy()];
    await assignAsAdmin(t1, ID.nurse1, ID.m1, block(1, 10));
    await assert.rejects(
      assignAsAdmin(t2, ID.nurse1, ID.m2, block(1, 11)),
      rejectsWith('DAM_OVERLAP_NURSE'),
    );
    assert.equal(await status(t2), 'SOLICITADA');
  });

  it('2. misma máquina en bloques superpuestos -> DAM_OVERLAP_MACHINE', async () => {
    const [t1, t2] = [await createTherapy(), await createTherapy()];
    await assignAsAdmin(t1, ID.nurse1, ID.m1, block(2, 10));
    await assert.rejects(
      assignAsAdmin(t2, ID.nurse2, ID.m1, block(2, 11)),
      rejectsWith('DAM_OVERLAP_MACHINE'),
    );
  });

  it('3a. dos asignaciones simultáneas: la 2ª espera a la 1ª y falla (determinista)', async () => {
    const [t1, t2] = [await createTherapy(), await createTherapy()];
    let releaseA;
    const gate = new Promise((r) => (releaseA = r));
    let aAssigned;
    const aReady = new Promise((r) => (aAssigned = r));

    const a = asUser(ID.admin, async (c) => {
      await assign(c, t1, ID.nurse1, ID.m1, block(3, 10));
      aAssigned();
      await gate;
    });
    await aReady;

    let bDone = false;
    const b = assignAsAdmin(t2, ID.nurse1, ID.m2, block(3, 10)).finally(() => (bDone = true));
    b.catch(() => {});
    try {
      await new Promise((r) => setTimeout(r, 300));
      assert.equal(bDone, false, 'B debería estar bloqueada esperando a A');
    } finally {
      releaseA();
    }
    await a;
    await assert.rejects(b, rejectsWith('DAM_OVERLAP_NURSE'));
  });

  it('3b. 20 carreras en paralelo (Promise.all): exactamente 1 gana cada vez', async () => {
    for (let i = 0; i < 20; i++) {
      const day = 100 + i;
      const [t1, t2] = [await createTherapy(), await createTherapy()];
      const results = await Promise.allSettled([
        assignAsAdmin(t1, ID.nurse2, ID.m1, block(day, 10)),
        assignAsAdmin(t2, ID.nurse2, ID.m2, block(day, 10)),
      ]);
      const ok = results.filter((r) => r.status === 'fulfilled').length;
      assert.equal(ok, 1, `iteración ${i}: ganaron ${ok} en vez de 1`);
      const fail = results.find((r) => r.status === 'rejected');
      assert.match(fail.reason.message, /DAM_OVERLAP_NURSE/);
    }
  });

  it('4. bloques contiguos [10,12) y [12,14) del mismo recurso son válidos', async () => {
    const [t1, t2] = [await createTherapy(), await createTherapy()];
    await assignAsAdmin(t1, ID.nurse1, ID.m1, block(4, 10));
    await assignAsAdmin(t2, ID.nurse1, ID.m1, block(4, 12));
    assert.equal(await status(t2), 'ASIGNADA');
  });

  it('5. cancelar una terapia asignada libera el recurso al instante', async () => {
    const [t1, t2] = [await createTherapy(), await createTherapy()];
    await assignAsAdmin(t1, ID.nurse1, ID.m1, block(5, 10));
    await assert.rejects(
      assignAsAdmin(t2, ID.nurse1, ID.m1, block(5, 10)),
      rejectsWith('DAM_OVERLAP'),
    );
    await asUser(ID.medA, (c) => c.query('select cancel_therapy($1, $2)', [t1, 'ya no se requiere']));
    await assignAsAdmin(t2, ID.nurse1, ID.m1, block(5, 10));
    assert.equal(await status(t2), 'ASIGNADA');
  });

  it('6. asignar con versión desactualizada -> DAM_STALE_VERSION', async () => {
    const t = await createTherapy();
    const v = await version(t);
    await assignAsAdmin(t, ID.nurse1, ID.m1, block(6, 10), v);
    await assert.rejects(
      assignAsAdmin(t, ID.nurse2, ID.m2, block(6, 14), v),
      rejectsWith('DAM_STALE_VERSION'),
    );
    await assignAsAdmin(t, ID.nurse2, ID.m2, block(6, 14), await version(t));
  });

  describe('7. transiciones y roles', () => {
    it('médico no puede asignar', async () => {
      const t = await createTherapy();
      await assert.rejects(
        asUser(ID.medA, (c) => assign(c, t, ID.nurse1, ID.m1, block(7, 10))),
        rejectsWith('DAM_FORBIDDEN'),
      );
    });

    it('no se puede confirmar una terapia que no está FINALIZADA', async () => {
      const t = await createTherapy();
      await assert.rejects(
        asUser(ID.medA, (c) => c.query('select confirm_therapy($1, $2)', [t, 'ok'])),
        rejectsWith('DAM_INVALID_TRANSITION'),
      );
    });

    it('enfermero no asignado no puede avanzar la terapia', async () => {
      const t = await createTherapy();
      await assignAsAdmin(t, ID.nurse1, ID.m1, block(8, 10));
      await assert.rejects(
        asUser(ID.nurse2, (c) => c.query('select advance_therapy($1)', [t])),
        rejectsWith('DAM_FORBIDDEN'),
      );
    });

    it('máquina en mantención no se puede asignar', async () => {
      const t = await createTherapy();
      await assert.rejects(
        assignAsAdmin(t, ID.nurse1, ID.mMaint, block(9, 10)),
        rejectsWith('DAM_MACHINE_UNAVAILABLE'),
      );
    });

    it('flujo completo: Solicitada -> ... -> Confirmada', async () => {
      const t = await createTherapy();
      await assignAsAdmin(t, ID.nurse1, ID.m1, block(10, 10));
      const nurse = (comment) =>
        asUser(ID.nurse1, (c) => c.query('select advance_therapy($1, $2)', [t, comment]));
      await nurse(null);
      await nurse(null);
      await assert.rejects(nurse(null), rejectsWith('DAM_COMMENT_REQUIRED'));
      await nurse('terapia sin incidentes');
      await asUser(ID.medA, (c) => c.query('select confirm_therapy($1, $2)', [t, 'conforme']));
      assert.equal(await status(t), 'CONFIRMADA');
      const ev = await pool.query('select count(*)::int n from therapy_events where therapy_id = $1', [t]);
      assert.equal(ev.rows[0].n, 6);
    });
  });

  it('8. RLS: un médico no ve terapias de otra institución; el enfermero solo las suyas', async () => {
    const tA = await createTherapy(ID.medA);
    const tB = await createTherapy(ID.medB);
    const visibleIds = (uid) =>
      asUser(uid, async (c) => (await c.query('select id from therapies')).rows.map((r) => r.id));

    const medA = await visibleIds(ID.medA);
    assert.ok(medA.includes(tA) && !medA.includes(tB));
    const medB = await visibleIds(ID.medB);
    assert.ok(medB.includes(tB) && !medB.includes(tA));

    const direct = await asUser(ID.medB, (c) => c.query('select * from therapies where id = $1', [tA]));
    assert.equal(direct.rowCount, 0);

    await assignAsAdmin(tA, ID.nurse1, ID.m1, block(11, 10));
    const n1 = await visibleIds(ID.nurse1);
    assert.deepEqual(n1.filter((id) => [tA, tB].includes(id)), [tA]);
    const n2 = await visibleIds(ID.nurse2);
    assert.ok(!n2.includes(tA));

    const evB = await asUser(ID.medB, (c) =>
      c.query('select * from therapy_events where therapy_id = $1', [tA]));
    assert.equal(evB.rowCount, 0);
  });

  it('9. UPDATE / INSERT directo a therapies desde el cliente es rechazado', async () => {
    const t = await createTherapy();
    const upd = await asUser(ID.medA, (c) =>
      c.query("update therapies set status = 'CONFIRMADA' where id = $1", [t]));
    assert.equal(upd.rowCount, 0);
    assert.equal(await status(t), 'SOLICITADA');

    const adminUpd = await asUser(ID.admin, (c) =>
      c.query("update therapies set status = 'CONFIRMADA' where id = $1", [t]));
    assert.equal(adminUpd.rowCount, 0);
    assert.equal(await status(t), 'SOLICITADA');

    await assert.rejects(
      asUser(ID.medA, (c) =>
        c.query(
          `insert into therapies (institution_id, requested_by, window_start, window_end)
           values ($1, $2, now(), now() + interval '1 hour')`,
          [ID.instA, ID.medA],
        )),
      /row-level security/,
    );
  });
});
