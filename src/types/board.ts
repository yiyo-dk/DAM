export type TherapyPriority = 'NORMAL' | 'ALTA' | 'URGENTE';

export type TherapyStatus =
  | 'SOLICITADA'
  | 'ASIGNADA'
  | 'EN_CAMINO'
  | 'EN_CURSO'
  | 'FINALIZADA'
  | 'CONFIRMADA'
  | 'RECHAZADA'
  | 'CANCELADA';

export type MachineStatus = 'DISPONIBLE' | 'EN_MANTENCION';

export interface BoardEmployee {
  id: string;
  fullName: string;
}

export interface BoardMachine {
  id: string;
  code: string;
  name: string;
  status: MachineStatus;
}

export interface UnassignedTherapy {
  id: string;
  patientName: string;
  location: string;
  durationHours: number;
  priority: TherapyPriority;
  version: number;
  windowStart?: string;
  windowEnd?: string;
}

export interface ScheduledTherapy {
  id: string;
  patientName: string;
  location: string;
  nurseId: string;
  machineId: string;
  machineName: string;
  dateKey: string;
  startHour: number;
  endHour: number;
  status: Exclude<TherapyStatus, 'SOLICITADA'>;
  priority: TherapyPriority;
  version: number;
  windowStart?: string;
  windowEnd?: string;
}

export type ActiveDragItem =
  | { kind: 'unassigned'; therapy: UnassignedTherapy }
  | { kind: 'scheduled'; therapy: ScheduledTherapy };

export interface AssignModalPrefill {
  dateKey: string;
  nurseId?: string;
  startHour?: number;
}

export type AssignModalRequest =
  | { mode: 'therapy'; target: ActiveDragItem; preferredDateKey?: string }
  | { mode: 'slot'; prefill: AssignModalPrefill };

export interface DropPreviewState {
  nurseId: string;
  startHour: number;
  endHour: number;
  valid: boolean;
  machine?: BoardMachine;
  conflictReason?: string;
}
