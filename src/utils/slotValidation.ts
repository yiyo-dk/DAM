import type { DamErrorCode } from '../api/errors';
import type {
  BoardMachine,
  ScheduledTherapy,
  TherapyStatus,
} from '../types/board';

const BLOCKING_STATUSES = new Set<TherapyStatus>([
  'ASIGNADA',
  'EN_CAMINO',
  'EN_CURSO',
]);

/**
 * Intervalos semiabiertos `[startA, endA)` y `[startB, endB)`, equivalente a
 * `tstzrange(scheduled_start, scheduled_end, '[)') with &&` en `poc/schema.sql`.
 */
export function rangesOverlap(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
): boolean {
  return startA < endB && startB < endA;
}

/**
 * Determina si una hora de inicio en un día calendario (`targetDateKey`) ya pasó
 * respecto al día y hora actuales (`todayDateKey`, `currentDecimalHour`).
 */
export function isSlotInPast(
  startHour: number,
  targetDateKey: string,
  todayDateKey: string,
  currentDecimalHour: number,
): boolean {
  if (targetDateKey < todayDateKey) {
    return true;
  }
  if (targetDateKey > todayDateKey) {
    return false;
  }
  return startHour < currentDecimalHour;
}

/**
 * Calcula el primer bloque de media hora asignable en `targetDateKey` para la duración dada,
 * o `null` si el día ya pasó o no quedan bloques disponibles hoy.
 */
export function getEarliestAssignableStartHour(params: {
  targetDateKey: string;
  todayDateKey: string;
  currentDecimalHour: number;
  startHourMin: number;
  endHourMax: number;
  durationHours: number;
}): number | null {
  const {
    targetDateKey,
    todayDateKey,
    currentDecimalHour,
    startHourMin,
    endHourMax,
    durationHours,
  } = params;

  const maxStart = endHourMax - durationHours;
  if (maxStart < startHourMin || targetDateKey < todayDateKey) {
    return null;
  }

  if (targetDateKey > todayDateKey) {
    return startHourMin;
  }

  const nextHalfHour = Math.ceil(currentDecimalHour * 2) / 2;
  const candidate = Math.max(startHourMin, nextHalfHour);
  return candidate <= maxStart ? candidate : null;
}

export interface SlotValidationResult {
  valid: boolean;
  availableMachines: BoardMachine[];
  recommendedMachine?: BoardMachine;
  conflictCode?: DamErrorCode;
  conflictReason?: string;
}

export function evaluateSlotAvailability(params: {
  therapyId: string;
  nurseId: string;
  startHour: number;
  endHour: number;
  targetDateKey?: string;
  todayDateKey?: string;
  currentDecimalHour?: number;
  scheduledTherapies: ScheduledTherapy[];
  machines: BoardMachine[];
  preferredMachineId?: string;
}): SlotValidationResult {
  const {
    therapyId,
    nurseId,
    startHour,
    endHour,
    targetDateKey,
    todayDateKey,
    currentDecimalHour,
    scheduledTherapies,
    machines,
    preferredMachineId,
  } = params;

  if (endHour <= startHour) {
    return {
      valid: false,
      availableMachines: [],
      conflictCode: 'DAM_INVALID_TIME_RANGE',
      conflictReason: 'Rango horario inválido',
    };
  }

  if (targetDateKey && todayDateKey) {
    if (targetDateKey < todayDateKey) {
      return {
        valid: false,
        availableMachines: [],
        conflictCode: 'DAM_PAST_TIME',
        conflictReason: 'Día ya transcurrido',
      };
    }
    if (
      targetDateKey === todayDateKey &&
      typeof currentDecimalHour === 'number' &&
      startHour < currentDecimalHour
    ) {
      return {
        valid: false,
        availableMachines: [],
        conflictCode: 'DAM_PAST_TIME',
        conflictReason: 'Horario ya transcurrido',
      };
    }
  } else if (
    typeof currentDecimalHour === 'number' &&
    startHour < currentDecimalHour
  ) {
    return {
      valid: false,
      availableMachines: [],
      conflictCode: 'DAM_PAST_TIME',
      conflictReason: 'Horario ya transcurrido',
    };
  }

  const activeOverlapping = scheduledTherapies.filter(
    (item) =>
      item.id !== therapyId &&
      (!targetDateKey || item.dateKey === targetDateKey) &&
      BLOCKING_STATUSES.has(item.status) &&
      rangesOverlap(startHour, endHour, item.startHour, item.endHour),
  );

  const nurseConflict = activeOverlapping.some(
    (item) => item.nurseId === nurseId,
  );

  if (nurseConflict) {
    return {
      valid: false,
      availableMachines: [],
      conflictCode: 'DAM_OVERLAP_NURSE',
      conflictReason: 'Enfermero ocupado en este bloque',
    };
  }

  const busyMachineIds = new Set(
    activeOverlapping.map((item) => item.machineId),
  );

  const availableMachines = machines.filter(
    (machine) =>
      machine.status === 'DISPONIBLE' && !busyMachineIds.has(machine.id),
  );

  if (preferredMachineId) {
    const chosen = machines.find((m) => m.id === preferredMachineId);
    if (!chosen || chosen.status !== 'DISPONIBLE') {
      return {
        valid: false,
        availableMachines,
        conflictCode: 'DAM_MACHINE_UNAVAILABLE',
        conflictReason: 'Máquina en mantención',
      };
    }
    if (busyMachineIds.has(preferredMachineId)) {
      return {
        valid: false,
        availableMachines,
        conflictCode: 'DAM_OVERLAP_MACHINE',
        conflictReason: `${chosen.name} ocupada en este bloque`,
      };
    }
    return {
      valid: true,
      availableMachines,
      recommendedMachine: chosen,
    };
  }

  if (availableMachines.length === 0) {
    return {
      valid: false,
      availableMachines: [],
      conflictCode: 'DAM_OVERLAP_MACHINE',
      conflictReason: 'Sin máquinas disponibles en este horario',
    };
  }

  return {
    valid: true,
    availableMachines,
    recommendedMachine: availableMachines[0],
  };
}
