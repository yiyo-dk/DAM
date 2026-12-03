import { describe, expect, it } from 'vitest';
import {
  canAddNurseComment,
  canAdvanceTherapy,
  canCancelTherapy,
  canConfirmTherapy,
  canEditTherapy,
  canRejectTherapy,
  canUploadAttachment,
  canViewTherapy,
  getNextNurseStatus,
  isTransitionAllowed,
  MAX_ATTACHMENT_SIZE_BYTES,
  validateAttachmentFile,
  validateTherapyWindow,
  type ActorIdentity,
  type TherapyRuleTarget,
} from './therapyRules';
import type { TherapyStatus, UserRole } from '../types/therapy';

const INST_A = 'inst-a';
const INST_B = 'inst-b';

const admin: ActorIdentity = { id: 'admin-1', role: 'ADMIN_DAM', institutionId: null };
const medA: ActorIdentity = { id: 'med-a', role: 'MEDICO', institutionId: INST_A };
const medB: ActorIdentity = { id: 'med-b', role: 'MEDICO', institutionId: INST_B };
const nurse1: ActorIdentity = { id: 'nurse-1', role: 'ENFERMERO', institutionId: null };
const nurse2: ActorIdentity = { id: 'nurse-2', role: 'ENFERMERO', institutionId: null };

function makeTherapy(
  status: TherapyStatus,
  overrides: Partial<TherapyRuleTarget> = {},
): TherapyRuleTarget {
  return {
    institutionId: INST_A,
    nurseId: status === 'SOLICITADA' || status === 'RECHAZADA' ? null : nurse1.id,
    status,
    ...overrides,
  };
}

describe('therapyRules — máquina de estados', () => {
  it('permite únicamente las transiciones válidas por rol según PROPOSAL.md', () => {
    expect(isTransitionAllowed('SOLICITADA', 'ASIGNADA', 'ADMIN_DAM')).toBe(true);
    expect(isTransitionAllowed('SOLICITADA', 'RECHAZADA', 'ADMIN_DAM')).toBe(true);
    expect(isTransitionAllowed('SOLICITADA', 'CANCELADA', 'MEDICO')).toBe(true);
    expect(isTransitionAllowed('SOLICITADA', 'CANCELADA', 'ADMIN_DAM')).toBe(true);

    expect(isTransitionAllowed('ASIGNADA', 'ASIGNADA', 'ADMIN_DAM')).toBe(true);
    expect(isTransitionAllowed('ASIGNADA', 'EN_CAMINO', 'ENFERMERO')).toBe(true);
    expect(isTransitionAllowed('ASIGNADA', 'CANCELADA', 'MEDICO')).toBe(true);
    expect(isTransitionAllowed('ASIGNADA', 'CANCELADA', 'ADMIN_DAM')).toBe(true);

    expect(isTransitionAllowed('EN_CAMINO', 'EN_CURSO', 'ENFERMERO')).toBe(true);
    expect(isTransitionAllowed('EN_CAMINO', 'CANCELADA', 'ADMIN_DAM')).toBe(true);

    expect(isTransitionAllowed('EN_CURSO', 'FINALIZADA', 'ENFERMERO')).toBe(true);
    expect(isTransitionAllowed('FINALIZADA', 'CONFIRMADA', 'MEDICO')).toBe(true);
  });

  it('rechaza saltos de estado, roles no autorizados y salidas desde estados terminales', () => {
    expect(isTransitionAllowed('SOLICITADA', 'ASIGNADA', 'MEDICO')).toBe(false);
    expect(isTransitionAllowed('SOLICITADA', 'RECHAZADA', 'ENFERMERO')).toBe(false);
    expect(isTransitionAllowed('SOLICITADA', 'CONFIRMADA', 'MEDICO')).toBe(false);
    expect(isTransitionAllowed('ASIGNADA', 'EN_CURSO', 'ENFERMERO')).toBe(false);
    expect(isTransitionAllowed('EN_CAMINO', 'CANCELADA', 'MEDICO')).toBe(false);
    expect(isTransitionAllowed('EN_CURSO', 'CANCELADA', 'ADMIN_DAM')).toBe(false);
    expect(isTransitionAllowed('FINALIZADA', 'CONFIRMADA', 'ADMIN_DAM')).toBe(false);
    expect(isTransitionAllowed('FINALIZADA', 'CONFIRMADA', 'ENFERMERO')).toBe(false);

    const terminalStates: TherapyStatus[] = ['CONFIRMADA', 'RECHAZADA', 'CANCELADA'];
    const allStates: TherapyStatus[] = [
      'SOLICITADA',
      'ASIGNADA',
      'EN_CAMINO',
      'EN_CURSO',
      'FINALIZADA',
      'CONFIRMADA',
      'RECHAZADA',
      'CANCELADA',
    ];
    const roles: UserRole[] = ['ADMIN_DAM', 'MEDICO', 'ENFERMERO'];

    for (const from of terminalStates) {
      for (const to of allStates) {
        for (const role of roles) {
          expect(isTransitionAllowed(from, to, role)).toBe(false);
        }
      }
    }
  });

  it('calcula el siguiente estado secuencial del enfermero correctamente', () => {
    expect(getNextNurseStatus('ASIGNADA')).toBe('EN_CAMINO');
    expect(getNextNurseStatus('EN_CAMINO')).toBe('EN_CURSO');
    expect(getNextNurseStatus('EN_CURSO')).toBe('FINALIZADA');
    expect(getNextNurseStatus('SOLICITADA')).toBeNull();
    expect(getNextNurseStatus('FINALIZADA')).toBeNull();
    expect(getNextNurseStatus('CONFIRMADA')).toBeNull();
    expect(getNextNurseStatus('CANCELADA')).toBeNull();
    expect(getNextNurseStatus('RECHAZADA')).toBeNull();
  });
});

describe('therapyRules — permisos y aislamiento por rol/institución', () => {
  it('aísla la visibilidad: ADMIN ve todo, MEDICO solo su institución, ENFERMERO solo asignadas', () => {
    const tInstA = makeTherapy('ASIGNADA');
    expect(canViewTherapy(admin, tInstA)).toBe(true);
    expect(canViewTherapy(medA, tInstA)).toBe(true);
    expect(canViewTherapy(medB, tInstA)).toBe(false);
    expect(canViewTherapy(nurse1, tInstA)).toBe(true);
    expect(canViewTherapy(nurse2, tInstA)).toBe(false);
  });

  it('permite editar orden solo al médico de la misma institución y en estado SOLICITADA', () => {
    expect(canEditTherapy(medA, makeTherapy('SOLICITADA'))).toBe(true);
    expect(canEditTherapy(medB, makeTherapy('SOLICITADA'))).toBe(false);
    expect(canEditTherapy(admin, makeTherapy('SOLICITADA'))).toBe(false);
    expect(canEditTherapy(nurse1, makeTherapy('SOLICITADA'))).toBe(false);

    const lockedStatuses: TherapyStatus[] = [
      'ASIGNADA',
      'EN_CAMINO',
      'EN_CURSO',
      'FINALIZADA',
      'CONFIRMADA',
      'CANCELADA',
      'RECHAZADA',
    ];
    for (const status of lockedStatuses) {
      expect(canEditTherapy(medA, makeTherapy(status))).toBe(false);
    }
  });

  it('bloquea la carga de adjuntos desde EN_CAMINO en adelante y para otra institución', () => {
    expect(canUploadAttachment(medA, makeTherapy('SOLICITADA'))).toBe(true);
    expect(canUploadAttachment(medA, makeTherapy('ASIGNADA'))).toBe(true);
    expect(canUploadAttachment(medB, makeTherapy('SOLICITADA'))).toBe(false);
    expect(canUploadAttachment(admin, makeTherapy('SOLICITADA'))).toBe(false);
    expect(canUploadAttachment(medA, makeTherapy('EN_CAMINO'))).toBe(false);
    expect(canUploadAttachment(medA, makeTherapy('EN_CURSO'))).toBe(false);
    expect(canUploadAttachment(medA, makeTherapy('FINALIZADA'))).toBe(false);
    expect(canUploadAttachment(medA, makeTherapy('CONFIRMADA'))).toBe(false);
  });

  it('aplica reglas de cancelación y rechazo por rol y estado', () => {
    expect(canCancelTherapy(medA, makeTherapy('SOLICITADA'))).toBe(true);
    expect(canCancelTherapy(medA, makeTherapy('ASIGNADA'))).toBe(true);
    expect(canCancelTherapy(medA, makeTherapy('EN_CAMINO'))).toBe(false);
    expect(canCancelTherapy(medA, makeTherapy('EN_CURSO'))).toBe(false);
    expect(canCancelTherapy(medB, makeTherapy('SOLICITADA'))).toBe(false);

    expect(canCancelTherapy(admin, makeTherapy('SOLICITADA'))).toBe(true);
    expect(canCancelTherapy(admin, makeTherapy('ASIGNADA'))).toBe(true);
    expect(canCancelTherapy(admin, makeTherapy('EN_CAMINO'))).toBe(true);
    expect(canCancelTherapy(admin, makeTherapy('EN_CURSO'))).toBe(false);

    expect(canCancelTherapy(nurse1, makeTherapy('ASIGNADA'))).toBe(false);

    expect(canRejectTherapy(admin, makeTherapy('SOLICITADA'))).toBe(true);
    expect(canRejectTherapy(admin, makeTherapy('ASIGNADA'))).toBe(false);
    expect(canRejectTherapy(medA, makeTherapy('SOLICITADA'))).toBe(false);
  });

  it('restringe avance y comentarios al enfermero asignado y confirmación al médico de la institución', () => {
    expect(canAdvanceTherapy(nurse1, makeTherapy('ASIGNADA'))).toBe(true);
    expect(canAdvanceTherapy(nurse1, makeTherapy('EN_CAMINO'))).toBe(true);
    expect(canAdvanceTherapy(nurse1, makeTherapy('EN_CURSO'))).toBe(true);
    expect(canAdvanceTherapy(nurse1, makeTherapy('FINALIZADA'))).toBe(false);
    expect(canAdvanceTherapy(nurse2, makeTherapy('ASIGNADA'))).toBe(false);
    expect(canAdvanceTherapy(admin, makeTherapy('ASIGNADA'))).toBe(false);

    expect(canAddNurseComment(nurse1, makeTherapy('EN_CURSO'))).toBe(true);
    expect(canAddNurseComment(nurse1, makeTherapy('FINALIZADA'))).toBe(true);
    expect(canAddNurseComment(nurse1, makeTherapy('CONFIRMADA'))).toBe(false);
    expect(canAddNurseComment(nurse2, makeTherapy('EN_CURSO'))).toBe(false);

    expect(canConfirmTherapy(medA, makeTherapy('FINALIZADA'))).toBe(true);
    expect(canConfirmTherapy(medB, makeTherapy('FINALIZADA'))).toBe(false);
    expect(canConfirmTherapy(medA, makeTherapy('EN_CURSO'))).toBe(false);
    expect(canConfirmTherapy(admin, makeTherapy('FINALIZADA'))).toBe(false);
    expect(canConfirmTherapy(nurse1, makeTherapy('FINALIZADA'))).toBe(false);
  });
});

describe('therapyRules — validación de archivos adjuntos y ventanas horarias', () => {
  it('valida MIME permitidos y tamaño máximo de 5 MB', () => {
    expect(
      validateAttachmentFile({
        name: 'electrolitos.pdf',
        type: 'application/pdf',
        size: 1024,
      }),
    ).toEqual({ valid: true });

    expect(
      validateAttachmentFile({
        name: 'ecg.png',
        type: 'image/png',
        size: MAX_ATTACHMENT_SIZE_BYTES,
      }),
    ).toEqual({ valid: true });

    expect(
      validateAttachmentFile({
        name: 'placa.jpg',
        type: '',
        size: 50_000,
      }),
    ).toEqual({ valid: true });

    expect(
      validateAttachmentFile({
        name: 'script.js',
        type: 'application/javascript',
        size: 200,
      }),
    ).toEqual({ valid: false, code: 'DAM_INVALID_FILE_TYPE' });

    expect(
      validateAttachmentFile({
        name: 'vacio.pdf',
        type: 'application/pdf',
        size: 0,
      }),
    ).toEqual({ valid: false, code: 'DAM_FILE_TOO_LARGE' });

    expect(
      validateAttachmentFile({
        name: 'enorme.pdf',
        type: 'application/pdf',
        size: MAX_ATTACHMENT_SIZE_BYTES + 1,
      }),
    ).toEqual({ valid: false, code: 'DAM_FILE_TOO_LARGE' });
  });

  it('valida rangos horarios y rechaza fechas invertidas o pasadas', () => {
    const now = new Date('2026-12-03T12:00:00.000Z');
    const futureStart = new Date('2026-12-03T14:00:00.000Z');
    const futureEnd = new Date('2026-12-03T18:00:00.000Z');
    const pastStart = new Date('2026-12-03T09:00:00.000Z');

    const ok = validateTherapyWindow(futureStart, futureEnd, { now });
    expect(ok).toEqual({
      valid: true,
      startIso: futureStart.toISOString(),
      endIso: futureEnd.toISOString(),
    });

    expect(validateTherapyWindow(futureEnd, futureStart, { now })).toEqual({
      valid: false,
      code: 'DAM_INVALID_TIME_RANGE',
    });

    expect(validateTherapyWindow('fecha-invalida', futureEnd, { now })).toEqual({
      valid: false,
      code: 'DAM_INVALID_TIME_RANGE',
    });

    expect(validateTherapyWindow(pastStart, futureEnd, { now })).toEqual({
      valid: false,
      code: 'DAM_PAST_TIME',
    });

    expect(
      validateTherapyWindow(pastStart, futureEnd, { now, allowPast: true })
        .valid,
    ).toBe(true);
  });
});
