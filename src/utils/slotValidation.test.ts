import { describe, expect, it } from 'vitest';
import type { BoardMachine, ScheduledTherapy } from '../types/board';
import { evaluateSlotAvailability, rangesOverlap } from './slotValidation';

const MACHINES: BoardMachine[] = [
  { id: 'm-1', code: 'M-01', name: 'Máquina M-01', status: 'DISPONIBLE' },
  { id: 'm-2', code: 'M-02', name: 'Máquina M-02', status: 'DISPONIBLE' },
  { id: 'm-maint', code: 'M-04', name: 'Máquina M-04', status: 'EN_MANTENCION' },
];

function makeScheduled(
  overrides: Partial<ScheduledTherapy> = {},
): ScheduledTherapy {
  return {
    id: 't-existing',
    patientName: 'Paciente Test',
    location: 'Clínica A',
    nurseId: 'nurse-1',
    machineId: 'm-1',
    machineName: 'Máquina M-01',
    startHour: 10,
    endHour: 12,
    status: 'ASIGNADA',
    priority: 'ALTA',
    version: 1,
    ...overrides,
  };
}

describe('slotValidation — rangos semiabiertos [start, end)', () => {
  it('detecta superposición parcial y permite bloques contiguos exactos', () => {
    expect(rangesOverlap(10, 12, 11, 13)).toBe(true);
    expect(rangesOverlap(10, 14, 11, 12)).toBe(true);
    expect(rangesOverlap(10, 12, 10, 12)).toBe(true);
    expect(rangesOverlap(10, 12, 12, 14)).toBe(false);
    expect(rangesOverlap(12, 14, 10, 12)).toBe(false);
  });
});

describe('slotValidation — evaluateSlotAvailability', () => {
  it('rechaza rangos inválidos y horarios pasados', () => {
    const badRange = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-1',
      startHour: 14,
      endHour: 12,
      scheduledTherapies: [],
      machines: MACHINES,
    });
    expect(badRange.valid).toBe(false);
    expect(badRange.conflictCode).toBe('DAM_INVALID_TIME_RANGE');

    const pastSlot = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-1',
      startHour: 9,
      endHour: 11,
      currentDecimalHour: 10.5,
      scheduledTherapies: [],
      machines: MACHINES,
    });
    expect(pastSlot.valid).toBe(false);
    expect(pastSlot.conflictCode).toBe('DAM_PAST_TIME');
  });

  it('detecta conflicto de enfermero en bloque superpuesto y permite bloques contiguos', () => {
    const existing = [makeScheduled({ nurseId: 'nurse-1', startHour: 10, endHour: 12 })];

    const overlap = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-1',
      startHour: 11,
      endHour: 13,
      scheduledTherapies: existing,
      machines: MACHINES,
    });
    expect(overlap.valid).toBe(false);
    expect(overlap.conflictCode).toBe('DAM_OVERLAP_NURSE');

    const contiguous = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-1',
      startHour: 12,
      endHour: 14,
      scheduledTherapies: existing,
      machines: MACHINES,
    });
    expect(contiguous.valid).toBe(true);
    expect(contiguous.recommendedMachine?.id).toBe('m-1');
  });

  it('detecta conflicto de máquina y excluye máquinas EN_MANTENCION', () => {
    const existing = [
      makeScheduled({ id: 't-1', nurseId: 'nurse-1', machineId: 'm-1', startHour: 10, endHour: 12 }),
    ];

    const maint = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-2',
      startHour: 10,
      endHour: 12,
      scheduledTherapies: existing,
      machines: MACHINES,
      preferredMachineId: 'm-maint',
    });
    expect(maint.valid).toBe(false);
    expect(maint.conflictCode).toBe('DAM_MACHINE_UNAVAILABLE');

    const busyPreferred = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-2',
      startHour: 11,
      endHour: 13,
      scheduledTherapies: existing,
      machines: MACHINES,
      preferredMachineId: 'm-1',
    });
    expect(busyPreferred.valid).toBe(false);
    expect(busyPreferred.conflictCode).toBe('DAM_OVERLAP_MACHINE');

    const autoAssign = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-2',
      startHour: 11,
      endHour: 13,
      scheduledTherapies: existing,
      machines: MACHINES,
    });
    expect(autoAssign.valid).toBe(true);
    expect(autoAssign.availableMachines.map((m) => m.id)).toEqual(['m-2']);
    expect(autoAssign.recommendedMachine?.id).toBe('m-2');
  });

  it('retorna DAM_OVERLAP_MACHINE cuando todas las máquinas operativas están ocupadas', () => {
    const existing = [
      makeScheduled({ id: 't-1', nurseId: 'nurse-1', machineId: 'm-1', startHour: 10, endHour: 12 }),
      makeScheduled({ id: 't-2', nurseId: 'nurse-2', machineId: 'm-2', startHour: 10, endHour: 12 }),
    ];

    const result = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-3',
      startHour: 10.5,
      endHour: 12.5,
      scheduledTherapies: existing,
      machines: MACHINES,
    });
    expect(result.valid).toBe(false);
    expect(result.conflictCode).toBe('DAM_OVERLAP_MACHINE');
  });

  it('libera recursos de terapias CANCELADA/FINALIZADA/CONFIRMADA y no choca consigo misma al reasignar', () => {
    const nonBlocking = [
      makeScheduled({ id: 't-cancel', status: 'CANCELADA', startHour: 10, endHour: 12 }),
      makeScheduled({ id: 't-done', status: 'FINALIZADA', startHour: 10, endHour: 12 }),
      makeScheduled({ id: 't-conf', status: 'CONFIRMADA', startHour: 10, endHour: 12 }),
    ];

    const freed = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-1',
      startHour: 10,
      endHour: 12,
      scheduledTherapies: nonBlocking,
      machines: MACHINES,
      preferredMachineId: 'm-1',
    });
    expect(freed.valid).toBe(true);

    const selfReassign = evaluateSlotAvailability({
      therapyId: 't-self',
      nurseId: 'nurse-1',
      startHour: 10.5,
      endHour: 12.5,
      scheduledTherapies: [makeScheduled({ id: 't-self', startHour: 10, endHour: 12 })],
      machines: MACHINES,
      preferredMachineId: 'm-1',
    });
    expect(selfReassign.valid).toBe(true);
  });
});
