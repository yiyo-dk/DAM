import { describe, expect, it } from 'vitest';
import type { BoardMachine, ScheduledTherapy } from '../types/board';
import {
  evaluateSlotAvailability,
  getEarliestAssignableStartHour,
  isSlotInPast,
  rangesOverlap,
} from './slotValidation';

const MACHINES: BoardMachine[] = [
  { id: 'm-1', code: 'M-01', name: 'Máquina M-01', status: 'DISPONIBLE' },
  { id: 'm-2', code: 'M-02', name: 'Máquina M-02', status: 'DISPONIBLE' },
  { id: 'm-maint', code: 'M-04', name: 'Máquina M-04', status: 'EN_MANTENCION' },
];

const TODAY_KEY = '2026-12-03';
const TOMORROW_KEY = '2026-12-04';
const YESTERDAY_KEY = '2026-12-02';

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
    dateKey: TODAY_KEY,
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

  it('aísla conflictos por día calendario y habilita horarios tempranos en días futuros', () => {
    const todayBooking = [
      makeScheduled({
        id: 't-today',
        dateKey: TODAY_KEY,
        nurseId: 'nurse-1',
        machineId: 'm-1',
        startHour: 9,
        endHour: 11,
      }),
    ];

    // En mañana (2026-12-04), 9:00–11:00 está libre aunque hoy a las 20:30 ya pasó y esté ocupado hoy
    const tomorrowFree = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-1',
      startHour: 9,
      endHour: 11,
      targetDateKey: TOMORROW_KEY,
      todayDateKey: TODAY_KEY,
      currentDecimalHour: 20.5,
      scheduledTherapies: todayBooking,
      machines: MACHINES,
      preferredMachineId: 'm-1',
    });
    expect(tomorrowFree.valid).toBe(true);
    expect(tomorrowFree.recommendedMachine?.id).toBe('m-1');

    // En ayer (2026-12-02), cualquier horario se rechaza como pasado
    const yesterdayBlocked = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-1',
      startHour: 18,
      endHour: 20,
      targetDateKey: YESTERDAY_KEY,
      todayDateKey: TODAY_KEY,
      currentDecimalHour: 10,
      scheduledTherapies: [],
      machines: MACHINES,
    });
    expect(yesterdayBlocked.valid).toBe(false);
    expect(yesterdayBlocked.conflictCode).toBe('DAM_PAST_TIME');

    // Si hay otra terapia en mañana mismo, sí detecta el conflicto de enfermero
    const tomorrowConflict = evaluateSlotAvailability({
      therapyId: 't-new',
      nurseId: 'nurse-1',
      startHour: 10,
      endHour: 12,
      targetDateKey: TOMORROW_KEY,
      todayDateKey: TODAY_KEY,
      currentDecimalHour: 20.5,
      scheduledTherapies: [
        ...todayBooking,
        makeScheduled({
          id: 't-tomorrow',
          dateKey: TOMORROW_KEY,
          nurseId: 'nurse-1',
          machineId: 'm-2',
          startHour: 9,
          endHour: 11,
        }),
      ],
      machines: MACHINES,
    });
    expect(tomorrowConflict.valid).toBe(false);
    expect(tomorrowConflict.conflictCode).toBe('DAM_OVERLAP_NURSE');
  });

  it('calcula correctamente isSlotInPast y el primer bloque asignable por día', () => {
    expect(isSlotInPast(21, YESTERDAY_KEY, TODAY_KEY, 8)).toBe(true);
    expect(isSlotInPast(7, TOMORROW_KEY, TODAY_KEY, 21)).toBe(false);
    expect(isSlotInPast(9, TODAY_KEY, TODAY_KEY, 10.2)).toBe(true);
    expect(isSlotInPast(10.5, TODAY_KEY, TODAY_KEY, 10.2)).toBe(false);

    expect(
      getEarliestAssignableStartHour({
        targetDateKey: YESTERDAY_KEY,
        todayDateKey: TODAY_KEY,
        currentDecimalHour: 10,
        startHourMin: 7,
        endHourMax: 22,
        durationHours: 2,
      }),
    ).toBeNull();

    expect(
      getEarliestAssignableStartHour({
        targetDateKey: TODAY_KEY,
        todayDateKey: TODAY_KEY,
        currentDecimalHour: 20.25,
        startHourMin: 7,
        endHourMax: 22,
        durationHours: 3,
      }),
    ).toBeNull();

    expect(
      getEarliestAssignableStartHour({
        targetDateKey: TODAY_KEY,
        todayDateKey: TODAY_KEY,
        currentDecimalHour: 14.2,
        startHourMin: 7,
        endHourMax: 22,
        durationHours: 2,
      }),
    ).toBe(14.5);

    expect(
      getEarliestAssignableStartHour({
        targetDateKey: TOMORROW_KEY,
        todayDateKey: TODAY_KEY,
        currentDecimalHour: 20.25,
        startHourMin: 7,
        endHourMax: 22,
        durationHours: 3,
      }),
    ).toBe(7);
  });
});
