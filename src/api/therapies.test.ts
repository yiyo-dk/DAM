import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SEED_IDS } from '../data/seedData';
import {
  addTherapyComment,
  advanceTherapy,
  assignTherapy,
  cancelTherapy,
  confirmTherapy,
  createTherapy,
  fetchBoardData,
  fetchDoctorTherapies,
  fetchNurseTherapies,
  fetchTherapyDetail,
  getAttachmentSignedUrl,
  rejectTherapy,
  resetDemoStore,
  setDemoCurrentUser,
  updateTherapy,
  uploadTherapyAttachment,
} from './index';

function futureBlock(offsetHoursStart: number, durationHours = 2): [Date, Date] {
  const start = new Date(Date.now() + offsetHoursStart * 3_600_000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + durationHours * 3_600_000);
  return [start, end];
}

function createMockSupabase(overrides: {
  rpcImpl?: (fn: string, params: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
  uploadError?: unknown;
  removeSpy?: ReturnType<typeof vi.fn>;
  detailRow?: Record<string, unknown>;
} = {}): {
  client: SupabaseClient;
  rpcSpy: ReturnType<typeof vi.fn>;
  removeSpy: ReturnType<typeof vi.fn>;
} {
  const rpcSpy = vi.fn(
    overrides.rpcImpl ??
      (async () => ({ data: '00000000-0000-0000-0000-000000009999', error: null })),
  );
  const removeSpy = overrides.removeSpy ?? vi.fn(async () => ({ data: null, error: null }));

  const defaultRow = overrides.detailRow ?? {
    id: '00000000-0000-0000-0000-000000009999',
    institution_id: SEED_IDS.instSantaMaria,
    requested_by: SEED_IDS.medicoSantaMaria,
    nurse_id: null,
    machine_id: null,
    patient_name: 'Paciente Mock',
    patient_ref: 'UCI-01',
    modality: 'HEMODIALISIS',
    duration_hours: 2,
    clinical_notes: 'Notas',
    status: 'SOLICITADA',
    priority: 'URGENTE',
    window_start: new Date(Date.now() + 3_600_000).toISOString(),
    window_end: new Date(Date.now() + 10_800_000).toISOString(),
    scheduled_start: null,
    scheduled_end: null,
    closing_comment: null,
    version: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    institutions: { name: 'Clínica Santa María' },
    requester: { full_name: 'Dra. Camila Soto' },
    nurse: null,
    machines: null,
    attachments: [],
    therapy_events: [],
  };

  const client = {
    rpc: rpcSpy,
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(async () => ({ data: defaultRow, error: null })),
          single: vi.fn(async () => ({ data: defaultRow, error: null })),
        })),
      })),
    })),
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(async () => ({
          data: { path: 'mock/path' },
          error: overrides.uploadError ?? null,
        })),
        remove: removeSpy,
        createSignedUrl: vi.fn(async () => ({
          data: { signedUrl: 'https://signed.example/exam.pdf' },
          error: null,
        })),
      })),
    },
  } as unknown as SupabaseClient;

  return { client, rpcSpy, removeSpy };
}

describe('API contracts — cliente Supabase mockeado', () => {
  it('assignTherapy envía el contrato exacto al RPC y valida horario antes de llamar', async () => {
    const { client, rpcSpy } = createMockSupabase();
    const [start, end] = futureBlock(3, 2);

    const invalidRange = await assignTherapy(
      {
        therapyId: 't-1',
        nurseId: 'n-1',
        machineId: 'm-1',
        scheduledStart: end,
        scheduledEnd: start,
        expectedVersion: 1,
      },
      client,
    );
    expect(invalidRange.ok).toBe(false);
    if (!invalidRange.ok) expect(invalidRange.error.code).toBe('DAM_INVALID_TIME_RANGE');
    expect(rpcSpy).not.toHaveBeenCalled();

    const ok = await assignTherapy(
      {
        therapyId: 't-1',
        nurseId: 'n-1',
        machineId: 'm-1',
        scheduledStart: start,
        scheduledEnd: end,
        expectedVersion: 2,
      },
      client,
    );
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.data.version).toBe(3);
    expect(rpcSpy).toHaveBeenCalledWith('assign_therapy', {
      p_id: 't-1',
      p_nurse: 'n-1',
      p_machine: 'm-1',
      p_start: start.toISOString(),
      p_end: end.toISOString(),
      p_expected_version: 2,
    });
  });

  it('valida comentarios/motivos obligatorios en cliente antes de invocar RPCs', async () => {
    const { client, rpcSpy } = createMockSupabase();

    const emptyCancel = await cancelTherapy({ therapyId: 't-1', reason: '   ' }, client);
    expect(emptyCancel.ok).toBe(false);
    if (!emptyCancel.ok) expect(emptyCancel.error.code).toBe('DAM_REASON_REQUIRED');

    const emptyReject = await rejectTherapy({ therapyId: 't-1', reason: '' }, client);
    expect(emptyReject.ok).toBe(false);
    if (!emptyReject.ok) expect(emptyReject.error.code).toBe('DAM_REASON_REQUIRED');

    const emptyComment = await addTherapyComment({ therapyId: 't-1', comment: ' ' }, client);
    expect(emptyComment.ok).toBe(false);
    if (!emptyComment.ok) expect(emptyComment.error.code).toBe('DAM_COMMENT_REQUIRED');

    const emptyConfirm = await confirmTherapy({ therapyId: 't-1', comment: '' }, client);
    expect(emptyConfirm.ok).toBe(false);
    if (!emptyConfirm.ok) expect(emptyConfirm.error.code).toBe('DAM_COMMENT_REQUIRED');

    expect(rpcSpy).not.toHaveBeenCalled();
  });

  it('uploadTherapyAttachment rechaza formatos inválidos y limpia Storage si register_attachment falla', async () => {
    const badFile = new File(['hello'], 'notas.txt', { type: 'text/plain' });
    const { client: c1 } = createMockSupabase();
    const badRes = await uploadTherapyAttachment({ therapyId: 't-1', file: badFile }, c1);
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) expect(badRes.error.code).toBe('DAM_INVALID_FILE_TYPE');

    const pdfFile = new File(['%PDF-1.4'], 'examen.pdf', { type: 'application/pdf' });
    const { client: c2, removeSpy } = createMockSupabase({
      rpcImpl: async () => ({ data: null, error: { message: 'DAM_EDIT_LOCKED' } }),
    });
    const failedReg = await uploadTherapyAttachment({ therapyId: 't-1', file: pdfFile }, c2);
    expect(failedReg.ok).toBe(false);
    if (!failedReg.ok) expect(failedReg.error.code).toBe('DAM_EDIT_LOCKED');
    expect(removeSpy).toHaveBeenCalledTimes(1);
  });

  it('envía parámetros correctos a create_therapy y propaga errores RPC', async () => {
    const { client, rpcSpy } = createMockSupabase();
    const [start, end] = futureBlock(2, 4);

    const res = await createTherapy(
      {
        patientName: '  María Rojas  ',
        patientRef: ' UCI-05 ',
        modality: 'SLED',
        priority: 'URGENTE',
        durationHours: 3,
        windowStart: start,
        windowEnd: end,
        clinicalNotes: ' Hiperkalemia severa ',
      },
      client,
    );
    expect(res.ok).toBe(true);
    expect(rpcSpy).toHaveBeenCalledWith('create_therapy', {
      p_patient_name: 'María Rojas',
      p_patient_ref: 'UCI-05',
      p_modality: 'SLED',
      p_priority: 'URGENTE',
      p_duration_hours: 3,
      p_window_start: start.toISOString(),
      p_window_end: end.toISOString(),
      p_clinical_notes: 'Hiperkalemia severa',
    });

    const { client: errClient } = createMockSupabase({
      rpcImpl: async () => ({ data: null, error: { message: 'DAM_FORBIDDEN' } }),
    });
    const forbidden = await advanceTherapy({ therapyId: 't-1' }, errClient);
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) expect(forbidden.error.code).toBe('DAM_FORBIDDEN');
  });
});

describe('Flujo E2E completo, aislamiento por rol y concurrencia (demoStore)', () => {
  beforeEach(() => {
    resetDemoStore();
  });

  it('ejecuta el ciclo completo SOLICITADA -> ASIGNADA -> EN_CAMINO -> EN_CURSO -> FINALIZADA -> CONFIRMADA', async () => {
    // 1. Médico A crea solicitud y adjunta examen
    setDemoCurrentUser(SEED_IDS.medicoSantaMaria);
    const [winStart, winEnd] = futureBlock(2, 6);
    const created = await createTherapy({
      patientName: 'Roberto Díaz',
      patientRef: 'UCI-CAMA-12',
      modality: 'HEMODIALISIS',
      priority: 'URGENTE',
      durationHours: 2,
      windowStart: winStart,
      windowEnd: winEnd,
      clinicalNotes: 'IRA KDIGO 3',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const therapyId = created.data.id;
    expect(created.data.status).toBe('SOLICITADA');

    const exam = new File(['%PDF-1.4'], 'potasio.pdf', { type: 'application/pdf' });
    const uploaded = await uploadTherapyAttachment({ therapyId, file: exam });
    expect(uploaded.ok).toBe(true);

    // Médico A puede editar mientras está SOLICITADA
    const edited = await updateTherapy({
      therapyId,
      patientName: 'Roberto Díaz G.',
      patientRef: 'UCI-CAMA-12',
      modality: 'SLED',
      priority: 'URGENTE',
      durationHours: 2,
      windowStart: winStart,
      windowEnd: winEnd,
      clinicalNotes: 'IRA KDIGO 3 + hiperkalemia',
      expectedVersion: created.data.version,
    });
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.data.version).toBe(2);

    // 2. Admin DAM asigna enfermero y máquina
    setDemoCurrentUser(SEED_IDS.adminDam);
    const [slotStart, slotEnd] = futureBlock(48, 2);
    const assigned = await assignTherapy({
      therapyId,
      nurseId: SEED_IDS.nurseAna,
      machineId: SEED_IDS.machine01,
      scheduledStart: slotStart,
      scheduledEnd: slotEnd,
      expectedVersion: edited.data.version,
    });
    expect(assigned.ok).toBe(true);

    // Médico A ya NO puede editar una vez ASIGNADA
    setDemoCurrentUser(SEED_IDS.medicoSantaMaria);
    const lockedEdit = await updateTherapy({
      therapyId,
      patientName: 'Cambio bloqueado',
      patientRef: 'UCI-CAMA-12',
      modality: 'SLED',
      priority: 'URGENTE',
      durationHours: 2,
      windowStart: winStart,
      windowEnd: winEnd,
      clinicalNotes: 'Intento post-asignación',
      expectedVersion: 3,
    });
    expect(lockedEdit.ok).toBe(false);
    if (!lockedEdit.ok) expect(lockedEdit.error.code).toBe('DAM_EDIT_LOCKED');

    // 3. Enfermero asignado avanza estados y agrega comentario clínico
    setDemoCurrentUser(SEED_IDS.nurseAna);
    const enCamino = await advanceTherapy({ therapyId });
    expect(enCamino.ok && enCamino.data.status === 'EN_CAMINO').toBe(true);

    // Médico A ya NO puede adjuntar exámenes desde EN_CAMINO
    setDemoCurrentUser(SEED_IDS.medicoSantaMaria);
    const lockedAttach = await uploadTherapyAttachment({ therapyId, file: exam });
    expect(lockedAttach.ok).toBe(false);
    if (!lockedAttach.ok) expect(lockedAttach.error.code).toBe('DAM_EDIT_LOCKED');

    setDemoCurrentUser(SEED_IDS.nurseAna);
    const enCurso = await advanceTherapy({ therapyId });
    expect(enCurso.ok && enCurso.data.status === 'EN_CURSO').toBe(true);

    const note = await addTherapyComment({
      therapyId,
      comment: 'Flujo estable 250 mL/min, sin hipotensión.',
    });
    expect(note.ok).toBe(true);

    // No puede finalizar sin reporte clínico obligatorio
    const failFinish = await advanceTherapy({ therapyId });
    expect(failFinish.ok).toBe(false);
    if (!failFinish.ok) expect(failFinish.error.code).toBe('DAM_COMMENT_REQUIRED');

    const finished = await advanceTherapy({
      therapyId,
      comment: 'Sesión completada sin incidentes. UF neta 1.400 mL.',
    });
    expect(finished.ok && finished.data.status === 'FINALIZADA').toBe(true);

    // 4. Médico A confirma cierre con comentario obligatorio
    setDemoCurrentUser(SEED_IDS.medicoSantaMaria);
    const confirmed = await confirmTherapy({
      therapyId,
      comment: 'Conforme con reporte y evolución clínica.',
    });
    expect(confirmed.ok).toBe(true);
    if (!confirmed.ok) return;
    expect(confirmed.data.status).toBe('CONFIRMADA');
    expect(confirmed.data.closingComment).toBe(
      'Conforme con reporte y evolución clínica.',
    );
    expect(confirmed.data.events.length).toBeGreaterThanOrEqual(7);
  });

  it('impone aislamiento multi-institución y por enfermero asignado', async () => {
    // Médico B (La Florida) no puede ver, cancelar, confirmar ni descargar adjuntos de Clínica A
    setDemoCurrentUser(SEED_IDS.medicoLaFlorida);

    const listB = await fetchDoctorTherapies();
    expect(listB.ok).toBe(true);
    if (listB.ok) {
      expect(
        listB.data.every((t) => t.institutionId === SEED_IDS.instLaFlorida),
      ).toBe(true);
      expect(
        listB.data.some((t) => t.id === SEED_IDS.therapySolicitadaUrgente),
      ).toBe(false);
    }

    const detailA = await fetchTherapyDetail(SEED_IDS.therapySolicitadaUrgente);
    expect(detailA.ok).toBe(false);
    if (!detailA.ok) expect(detailA.error.code).toBe('DAM_FORBIDDEN');

    const confirmA = await confirmTherapy({
      therapyId: SEED_IDS.therapyFinalizada,
      comment: 'Intento cruzado',
    });
    expect(confirmA.ok).toBe(false);
    if (!confirmA.ok) expect(confirmA.error.code).toBe('DAM_FORBIDDEN');

    const downloadA = await getAttachmentSignedUrl(
      `${SEED_IDS.therapySolicitadaUrgente}/00000000-0000-0000-0000-000000002001-electrolitos-plasmaticos.pdf`,
    );
    expect(downloadA.ok).toBe(false);
    if (!downloadA.ok) expect(downloadA.error.code).toBe('DAM_FORBIDDEN');

    // Enfermero Carlos no puede ver ni avanzar terapias asignadas a Ana
    setDemoCurrentUser(SEED_IDS.nurseCarlos);
    const nurseList = await fetchNurseTherapies();
    expect(nurseList.ok).toBe(true);
    if (nurseList.ok) {
      expect(nurseList.data.every((t) => t.nurseId === SEED_IDS.nurseCarlos)).toBe(
        true,
      );
    }

    const stealAdvance = await advanceTherapy({
      therapyId: SEED_IDS.therapyAsignada, // asignada a Ana
    });
    expect(stealAdvance.ok).toBe(false);
    if (!stealAdvance.ok) expect(stealAdvance.error.code).toBe('DAM_FORBIDDEN');
  });

  it('impide solapamientos de enfermero/máquina, máquina en mantención y versión obsoleta; libera al cancelar', async () => {
    setDemoCurrentUser(SEED_IDS.adminDam);
    const board = await fetchBoardData();
    expect(board.ok).toBe(true);

    const [slotStart, slotEnd] = futureBlock(72, 2);
    const [overlapStart, overlapEnd] = futureBlock(73, 2);

    // 1. Máquina en mantención rechazada
    const maintRes = await assignTherapy({
      therapyId: SEED_IDS.therapySolicitadaUrgente,
      nurseId: SEED_IDS.nurseAna,
      machineId: SEED_IDS.machine04Maint,
      scheduledStart: slotStart,
      scheduledEnd: slotEnd,
      expectedVersion: 1,
    });
    expect(maintRes.ok).toBe(false);
    if (!maintRes.ok) expect(maintRes.error.code).toBe('DAM_MACHINE_UNAVAILABLE');

    // 2. Asignación válida
    const first = await assignTherapy({
      therapyId: SEED_IDS.therapySolicitadaUrgente,
      nurseId: SEED_IDS.nurseAna,
      machineId: SEED_IDS.machine01,
      scheduledStart: slotStart,
      scheduledEnd: slotEnd,
      expectedVersion: 1,
    });
    expect(first.ok).toBe(true);

    // 3. Versión obsoleta rechazada
    const stale = await assignTherapy({
      therapyId: SEED_IDS.therapySolicitadaUrgente,
      nurseId: SEED_IDS.nurseCarlos,
      machineId: SEED_IDS.machine02,
      scheduledStart: slotStart,
      scheduledEnd: slotEnd,
      expectedVersion: 1,
    });
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.error.code).toBe('DAM_STALE_VERSION');

    // 4. Conflicto de enfermero en bloque superpuesto
    const overlapNurse = await assignTherapy({
      therapyId: SEED_IDS.therapySolicitadaAlta,
      nurseId: SEED_IDS.nurseAna,
      machineId: SEED_IDS.machine02,
      scheduledStart: overlapStart,
      scheduledEnd: overlapEnd,
      expectedVersion: 1,
    });
    expect(overlapNurse.ok).toBe(false);
    if (!overlapNurse.ok) expect(overlapNurse.error.code).toBe('DAM_OVERLAP_NURSE');

    // 5. Conflicto de máquina en bloque superpuesto
    const overlapMachine = await assignTherapy({
      therapyId: SEED_IDS.therapySolicitadaAlta,
      nurseId: SEED_IDS.nurseCarlos,
      machineId: SEED_IDS.machine01,
      scheduledStart: overlapStart,
      scheduledEnd: overlapEnd,
      expectedVersion: 1,
    });
    expect(overlapMachine.ok).toBe(false);
    if (!overlapMachine.ok) {
      expect(overlapMachine.error.code).toBe('DAM_OVERLAP_MACHINE');
    }

    // 6. Cancelar libera recursos inmediatamente para el mismo bloque
    const cancelled = await cancelTherapy({
      therapyId: SEED_IDS.therapySolicitadaUrgente,
      reason: 'Paciente derivado a pabellón',
    });
    expect(cancelled.ok && cancelled.data.status === 'CANCELADA').toBe(true);

    const reassigned = await assignTherapy({
      therapyId: SEED_IDS.therapySolicitadaAlta,
      nurseId: SEED_IDS.nurseAna,
      machineId: SEED_IDS.machine01,
      scheduledStart: slotStart,
      scheduledEnd: slotEnd,
      expectedVersion: 1,
    });
    expect(reassigned.ok).toBe(true);

    // 7. Rechazar solicitud pendiente con motivo obligatorio
    const rejected = await rejectTherapy({
      therapyId: SEED_IDS.therapySolicitadaNormalB,
      reason: 'Sin cobertura geográfica disponible en este turno',
    });
    expect(rejected.ok && rejected.data.status === 'RECHAZADA').toBe(true);
  });

  it('expone dateKey por fecha en fetchBoardData y permite agendar/reprogramar terapias en otros días', async () => {
    setDemoCurrentUser(SEED_IDS.adminDam);
    const initial = await fetchBoardData();
    expect(initial.ok).toBe(true);
    if (!initial.ok) return;

    const distinctDays = new Set(
      initial.data.scheduledTherapies.map((t) => t.dateKey),
    );
    expect(distinctDays.size).toBeGreaterThanOrEqual(3);

    // Programar solicitud pendiente para dentro de 3 días (09:00–12:00)
    const targetDay = new Date();
    targetDay.setDate(targetDay.getDate() + 3);
    targetDay.setHours(9, 0, 0, 0);
    const targetEnd = new Date(targetDay);
    targetEnd.setHours(12, 0, 0, 0);

    const assigned = await assignTherapy({
      therapyId: SEED_IDS.therapySolicitadaUrgente,
      nurseId: SEED_IDS.nurseAna,
      machineId: SEED_IDS.machine01,
      scheduledStart: targetDay,
      scheduledEnd: targetEnd,
      expectedVersion: 1,
    });
    expect(assigned.ok).toBe(true);

    const updated = await fetchBoardData();
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;

    const found = updated.data.scheduledTherapies.find(
      (t) => t.id === SEED_IDS.therapySolicitadaUrgente,
    );
    expect(found).toBeDefined();
    expect(found?.startHour).toBe(9);
    expect(found?.endHour).toBe(12);
    expect(found?.dateKey).toBe(
      `${targetDay.getFullYear()}-${String(targetDay.getMonth() + 1).padStart(2, '0')}-${String(targetDay.getDate()).padStart(2, '0')}`,
    );
  });
});
