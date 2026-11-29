export type DamErrorCode =
  | 'DAM_OVERLAP_NURSE'
  | 'DAM_OVERLAP_MACHINE'
  | 'DAM_MACHINE_UNAVAILABLE'
  | 'DAM_INVALID_NURSE'
  | 'DAM_STALE_VERSION'
  | 'DAM_INVALID_TRANSITION'
  | 'DAM_FORBIDDEN'
  | 'DAM_NOT_FOUND'
  | 'DAM_REASON_REQUIRED'
  | 'DAM_COMMENT_REQUIRED'
  | 'DAM_INVALID_TIME_RANGE'
  | 'DAM_PAST_TIME'
  | 'DAM_CONFIG_ERROR'
  | 'DAM_NETWORK_ERROR'
  | 'DAM_UNKNOWN_ERROR';

export interface DamApiError {
  code: DamErrorCode;
  message: string;
  rawMessage?: string;
  retryable: boolean;
  shouldRefreshBoard: boolean;
}

export const DAM_ERROR_MESSAGES: Record<DamErrorCode, string> = {
  DAM_OVERLAP_NURSE:
    'Conflicto de horario: el enfermero seleccionado ya tiene una terapia activa en ese bloque.',
  DAM_OVERLAP_MACHINE:
    'Conflicto de recurso: la máquina seleccionada ya está asignada en ese bloque.',
  DAM_MACHINE_UNAVAILABLE:
    'La máquina está en mantención y no puede ser asignada.',
  DAM_INVALID_NURSE:
    'El enfermero seleccionado no está activo o no es válido.',
  DAM_STALE_VERSION:
    'Esta terapia fue modificada por otro usuario. Se actualizó el tablero; intenta nuevamente.',
  DAM_INVALID_TRANSITION:
    'No es posible realizar esta acción en el estado actual de la terapia.',
  DAM_FORBIDDEN: 'No tienes permisos para ejecutar esta acción.',
  DAM_NOT_FOUND: 'No se encontró la terapia solicitada.',
  DAM_REASON_REQUIRED:
    'Debes ingresar un motivo o comentario clínico antes de continuar.',
  DAM_COMMENT_REQUIRED:
    'Debes ingresar un motivo o comentario clínico antes de continuar.',
  DAM_INVALID_TIME_RANGE:
    'La hora de término debe ser posterior a la hora de inicio.',
  DAM_PAST_TIME:
    'No es posible asignar una terapia en un horario que ya pasó.',
  DAM_CONFIG_ERROR:
    'Falta configurar la conexión con el servidor (variables de entorno de Supabase).',
  DAM_NETWORK_ERROR:
    'No se pudo conectar con el servidor. Verifica tu conexión e intenta nuevamente.',
  DAM_UNKNOWN_ERROR:
    'Ocurrió un error inesperado al procesar la operación.',
};

const KNOWN_DAM_CODES: DamErrorCode[] = [
  'DAM_OVERLAP_NURSE',
  'DAM_OVERLAP_MACHINE',
  'DAM_MACHINE_UNAVAILABLE',
  'DAM_INVALID_NURSE',
  'DAM_STALE_VERSION',
  'DAM_INVALID_TRANSITION',
  'DAM_FORBIDDEN',
  'DAM_NOT_FOUND',
  'DAM_REASON_REQUIRED',
  'DAM_COMMENT_REQUIRED',
  'DAM_INVALID_TIME_RANGE',
  'DAM_PAST_TIME',
  'DAM_CONFIG_ERROR',
];

const REFRESH_BOARD_CODES = new Set<DamErrorCode>([
  'DAM_STALE_VERSION',
  'DAM_OVERLAP_NURSE',
  'DAM_OVERLAP_MACHINE',
  'DAM_NOT_FOUND',
  'DAM_INVALID_TRANSITION',
  'DAM_MACHINE_UNAVAILABLE',
]);

const RETRYABLE_CODES = new Set<DamErrorCode>([
  'DAM_NETWORK_ERROR',
  'DAM_STALE_VERSION',
]);

function extractRawMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>;
    const parts = [record.message, record.details, record.hint].filter(
      (part): part is string => typeof part === 'string' && part.length > 0,
    );
    if (parts.length > 0) return parts.join(' — ');
  }
  return '';
}

export function createDamError(
  code: DamErrorCode,
  rawMessage?: string,
): DamApiError {
  return {
    code,
    message: DAM_ERROR_MESSAGES[code],
    rawMessage,
    retryable: RETRYABLE_CODES.has(code),
    shouldRefreshBoard: REFRESH_BOARD_CODES.has(code),
  };
}

export function parseDamError(error: unknown): DamApiError {
  const rawMessage = extractRawMessage(error);

  for (const code of KNOWN_DAM_CODES) {
    if (rawMessage.includes(code)) {
      return createDamError(code, rawMessage);
    }
  }

  if (
    rawMessage.includes('therapies_no_nurse_overlap')
  ) {
    return createDamError('DAM_OVERLAP_NURSE', rawMessage);
  }

  if (
    rawMessage.includes('therapies_no_machine_overlap')
  ) {
    return createDamError('DAM_OVERLAP_MACHINE', rawMessage);
  }

  if (
    rawMessage.includes('window_end > window_start') ||
    rawMessage.includes('scheduled_end > scheduled_start')
  ) {
    return createDamError('DAM_INVALID_TIME_RANGE', rawMessage);
  }

  if (
    rawMessage.includes('row-level security') ||
    rawMessage.includes('permission denied')
  ) {
    return createDamError('DAM_FORBIDDEN', rawMessage);
  }

  if (
    error instanceof TypeError ||
    rawMessage.toLowerCase().includes('failed to fetch') ||
    rawMessage.toLowerCase().includes('network')
  ) {
    return createDamError('DAM_NETWORK_ERROR', rawMessage);
  }

  return createDamError('DAM_UNKNOWN_ERROR', rawMessage || undefined);
}
