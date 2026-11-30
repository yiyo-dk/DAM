import type { MachineStatus, TherapyPriority, TherapyStatus } from './board';
import type { UserRole } from './navigation';

export type { MachineStatus, TherapyPriority, TherapyStatus, UserRole };

export type TherapyModality =
  | 'HEMODIALISIS'
  | 'SLED'
  | 'ULTRAFILTRACION'
  | 'HEMODIAFILTRACION';

export const THERAPY_MODALITY_LABELS: Record<TherapyModality, string> = {
  HEMODIALISIS: 'Hemodiálisis convencional',
  SLED: 'Diálisis sostenida de baja eficiencia (SLED)',
  ULTRAFILTRACION: 'Ultrafiltración aislada',
  HEMODIAFILTRACION: 'Hemodiafiltración venovenosa',
};

export type TherapyEventType =
  | 'STATUS_CHANGE'
  | 'ASSIGNMENT'
  | 'COMMENT'
  | 'ATTACHMENT';

export interface Institution {
  id: string;
  name: string;
  address: string;
  contactPhone?: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  institutionId: string | null;
  institutionName?: string;
  active: boolean;
}

export interface MachineRecord {
  id: string;
  code: string;
  model: string;
  status: MachineStatus;
}

export interface TherapyAttachment {
  id: string;
  therapyId: string;
  uploadedBy: string;
  uploadedByName?: string;
  fileName: string;
  storagePath: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  demoObjectUrl?: string;
}

export interface TherapyEvent {
  id: string;
  therapyId: string;
  actorId: string;
  actorName: string;
  actorRole?: UserRole;
  eventType: TherapyEventType;
  fromStatus: TherapyStatus | null;
  toStatus: TherapyStatus | null;
  comment: string | null;
  createdAt: string;
}

export interface TherapySummary {
  id: string;
  institutionId: string;
  institutionName: string;
  requestedBy: string;
  requestedByName: string;
  nurseId: string | null;
  nurseName: string | null;
  machineId: string | null;
  machineCode: string | null;
  machineName: string | null;
  patientName: string;
  patientRef: string;
  modality: TherapyModality;
  durationHours: number;
  clinicalNotes: string;
  status: TherapyStatus;
  priority: TherapyPriority;
  windowStart: string;
  windowEnd: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  closingComment: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  attachmentCount: number;
}

export interface TherapyDetail extends TherapySummary {
  attachments: TherapyAttachment[];
  events: TherapyEvent[];
}

export interface CreateTherapyInput {
  patientName: string;
  patientRef: string;
  modality: TherapyModality;
  priority: TherapyPriority;
  durationHours: number;
  windowStart: Date | string;
  windowEnd: Date | string;
  clinicalNotes: string;
}

export interface UpdateTherapyInput {
  therapyId: string;
  patientName: string;
  patientRef: string;
  modality: TherapyModality;
  priority: TherapyPriority;
  durationHours: number;
  windowStart: Date | string;
  windowEnd: Date | string;
  clinicalNotes: string;
  expectedVersion: number;
}

export interface CancelTherapyInput {
  therapyId: string;
  reason: string;
}

export interface RejectTherapyInput {
  therapyId: string;
  reason: string;
}

export interface AdvanceTherapyInput {
  therapyId: string;
  comment?: string;
}

export interface AddTherapyCommentInput {
  therapyId: string;
  comment: string;
}

export interface ConfirmTherapyInput {
  therapyId: string;
  comment: string;
}

export interface UploadAttachmentInput {
  therapyId: string;
  file: File;
}
