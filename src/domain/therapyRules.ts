import type {
  TherapyPriority,
  TherapyStatus,
  UserProfile,
  UserRole,
} from '../types/therapy';

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
] as const;

export const MAX_ATTACHMENT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const TERMINAL_STATUSES: ReadonlySet<TherapyStatus> = new Set([
  'CONFIRMADA',
  'RECHAZADA',
  'CANCELADA',
]);

export const ACTIVE_RESOURCE_STATUSES: ReadonlySet<TherapyStatus> = new Set([
  'ASIGNADA',
  'EN_CAMINO',
  'EN_CURSO',
]);

export const THERAPY_STATUS_LABELS: Record<TherapyStatus, string> = {
  SOLICITADA: 'Solicitada',
  ASIGNADA: 'Asignada',
  EN_CAMINO: 'En camino',
  EN_CURSO: 'En curso',
  FINALIZADA: 'Finalizada',
  CONFIRMADA: 'Confirmada',
  RECHAZADA: 'Rechazada',
  CANCELADA: 'Cancelada',
};

export const THERAPY_PRIORITY_LABELS: Record<TherapyPriority, string> = {
  URGENTE: 'Urgente',
  ALTA: 'Alta',
  NORMAL: 'Normal',
};

export interface TransitionRule {
  to: TherapyStatus;
  roles: readonly UserRole[];
}

export const ALLOWED_TRANSITIONS: Record<
  TherapyStatus,
  readonly TransitionRule[]
> = {
  SOLICITADA: [
    { to: 'ASIGNADA', roles: ['ADMIN_DAM'] },
    { to: 'RECHAZADA', roles: ['ADMIN_DAM'] },
    { to: 'CANCELADA', roles: ['MEDICO', 'ADMIN_DAM'] },
  ],
  ASIGNADA: [
    { to: 'ASIGNADA', roles: ['ADMIN_DAM'] },
    { to: 'EN_CAMINO', roles: ['ENFERMERO'] },
    { to: 'CANCELADA', roles: ['MEDICO', 'ADMIN_DAM'] },
  ],
  EN_CAMINO: [
    { to: 'EN_CURSO', roles: ['ENFERMERO'] },
    { to: 'CANCELADA', roles: ['ADMIN_DAM'] },
  ],
  EN_CURSO: [{ to: 'FINALIZADA', roles: ['ENFERMERO'] }],
  FINALIZADA: [{ to: 'CONFIRMADA', roles: ['MEDICO'] }],
  CONFIRMADA: [],
  RECHAZADA: [],
  CANCELADA: [],
};

export type TherapyRuleTarget = {
  institutionId: string;
  nurseId: string | null;
  status: TherapyStatus;
};

export type ActorIdentity = Pick<UserProfile, 'id' | 'role' | 'institutionId'>;

export function isTransitionAllowed(
  from: TherapyStatus,
  to: TherapyStatus,
  role: UserRole,
): boolean {
  const rules = ALLOWED_TRANSITIONS[from];
  return rules.some((rule) => rule.to === to && rule.roles.includes(role));
}

export function getNextNurseStatus(
  status: TherapyStatus,
): 'EN_CAMINO' | 'EN_CURSO' | 'FINALIZADA' | null {
  switch (status) {
    case 'ASIGNADA':
      return 'EN_CAMINO';
    case 'EN_CAMINO':
      return 'EN_CURSO';
    case 'EN_CURSO':
      return 'FINALIZADA';
    default:
      return null;
  }
}

function isSameInstitution(
  user: ActorIdentity,
  therapy: TherapyRuleTarget,
): boolean {
  return (
    user.institutionId !== null &&
    user.institutionId === therapy.institutionId
  );
}

export function canViewTherapy(
  user: ActorIdentity,
  therapy: TherapyRuleTarget,
): boolean {
  switch (user.role) {
    case 'ADMIN_DAM':
      return true;
    case 'MEDICO':
      return isSameInstitution(user, therapy);
    case 'ENFERMERO':
      return therapy.nurseId === user.id;
  }
}

export function canEditTherapy(
  user: ActorIdentity,
  therapy: TherapyRuleTarget,
): boolean {
  return (
    user.role === 'MEDICO' &&
    isSameInstitution(user, therapy) &&
    therapy.status === 'SOLICITADA'
  );
}

export function canUploadAttachment(
  user: ActorIdentity,
  therapy: TherapyRuleTarget,
): boolean {
  return (
    user.role === 'MEDICO' &&
    isSameInstitution(user, therapy) &&
    (therapy.status === 'SOLICITADA' || therapy.status === 'ASIGNADA')
  );
}

export function canCancelTherapy(
  user: ActorIdentity,
  therapy: TherapyRuleTarget,
): boolean {
  if (user.role === 'ADMIN_DAM') {
    return (
      therapy.status === 'SOLICITADA' ||
      therapy.status === 'ASIGNADA' ||
      therapy.status === 'EN_CAMINO'
    );
  }
  if (user.role === 'MEDICO' && isSameInstitution(user, therapy)) {
    return therapy.status === 'SOLICITADA' || therapy.status === 'ASIGNADA';
  }
  return false;
}

export function canRejectTherapy(
  user: ActorIdentity,
  therapy: TherapyRuleTarget,
): boolean {
  return user.role === 'ADMIN_DAM' && therapy.status === 'SOLICITADA';
}

export function canAdvanceTherapy(
  user: ActorIdentity,
  therapy: TherapyRuleTarget,
): boolean {
  return (
    user.role === 'ENFERMERO' &&
    therapy.nurseId === user.id &&
    getNextNurseStatus(therapy.status) !== null
  );
}

export function canAddNurseComment(
  user: ActorIdentity,
  therapy: TherapyRuleTarget,
): boolean {
  return (
    user.role === 'ENFERMERO' &&
    therapy.nurseId === user.id &&
    (therapy.status === 'ASIGNADA' ||
      therapy.status === 'EN_CAMINO' ||
      therapy.status === 'EN_CURSO' ||
      therapy.status === 'FINALIZADA')
  );
}

export function canConfirmTherapy(
  user: ActorIdentity,
  therapy: TherapyRuleTarget,
): boolean {
  return (
    user.role === 'MEDICO' &&
    isSameInstitution(user, therapy) &&
    therapy.status === 'FINALIZADA'
  );
}

export type AttachmentValidationResult =
  | { valid: true }
  | { valid: false; code: 'DAM_INVALID_FILE_TYPE' | 'DAM_FILE_TOO_LARGE' };

export function validateAttachmentFile(file: {
  type: string;
  size: number;
  name?: string;
}): AttachmentValidationResult {
  const normalizedType = file.type.trim().toLowerCase();
  const allowedByMime = (
    ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]
  ).includes(normalizedType);

  const lowerName = (file.name ?? '').trim().toLowerCase();
  const allowedByExtension =
    normalizedType === '' &&
    (lowerName.endsWith('.pdf') ||
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg'));

  if (!allowedByMime && !allowedByExtension) {
    return { valid: false, code: 'DAM_INVALID_FILE_TYPE' };
  }

  if (file.size <= 0 || file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return { valid: false, code: 'DAM_FILE_TOO_LARGE' };
  }

  return { valid: true };
}

export type WindowValidationResult =
  | { valid: true; startIso: string; endIso: string }
  | { valid: false; code: 'DAM_INVALID_TIME_RANGE' | 'DAM_PAST_TIME' };

export function validateTherapyWindow(
  windowStart: Date | string,
  windowEnd: Date | string,
  options?: { allowPast?: boolean; now?: Date },
): WindowValidationResult {
  const startDate =
    windowStart instanceof Date ? windowStart : new Date(windowStart);
  const endDate = windowEnd instanceof Date ? windowEnd : new Date(windowEnd);

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return { valid: false, code: 'DAM_INVALID_TIME_RANGE' };
  }

  if (endDate.getTime() <= startDate.getTime()) {
    return { valid: false, code: 'DAM_INVALID_TIME_RANGE' };
  }

  if (!options?.allowPast) {
    const nowMs = (options?.now ?? new Date()).getTime();
    if (startDate.getTime() < nowMs - 60_000) {
      return { valid: false, code: 'DAM_PAST_TIME' };
    }
  }

  return {
    valid: true,
    startIso: startDate.toISOString(),
    endIso: endDate.toISOString(),
  };
}
