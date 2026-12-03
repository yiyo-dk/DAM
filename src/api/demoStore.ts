import {
  createInitialSeedSnapshot,
  SEED_IDS,
  type SeedSnapshot,
} from '../data/seedData';
import {
  ACTIVE_RESOURCE_STATUSES,
  canAddNurseComment,
  canAdvanceTherapy,
  canCancelTherapy,
  canConfirmTherapy,
  canEditTherapy,
  canRejectTherapy,
  canUploadAttachment,
  canViewTherapy,
  getNextNurseStatus,
  validateAttachmentFile,
  validateTherapyWindow,
} from '../domain/therapyRules';
import type {
  BoardEmployee,
  BoardMachine,
  ScheduledTherapy,
  UnassignedTherapy,
} from '../types/board';
import type {
  AddTherapyCommentInput,
  AdvanceTherapyInput,
  CancelTherapyInput,
  ConfirmTherapyInput,
  CreateTherapyInput,
  Institution,
  RejectTherapyInput,
  TherapyAttachment,
  TherapyDetail,
  TherapySummary,
  UpdateTherapyInput,
  UploadAttachmentInput,
  UserProfile,
} from '../types/therapy';
import { scheduledRangeToLocalDayHours } from '../utils/date';
import { rangesOverlap } from '../utils/slotValidation';
import { createDamError } from './errors';
import type {
  ApiResult,
  AssignTherapyInput,
  AssignTherapyResult,
  BoardDataSnapshot,
} from './therapies';

let state: SeedSnapshot | null = null;
let currentUserId: string = SEED_IDS.adminDam;

function ensureStore(): SeedSnapshot {
  if (!state) {
    state = createInitialSeedSnapshot();
  }
  return state;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `demo-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function cloneDetail(item: TherapyDetail): TherapyDetail {
  return {
    ...item,
    attachments: item.attachments.map((att) => ({ ...att })),
    events: item.events.map((ev) => ({ ...ev })),
  };
}

function toSummary(item: TherapyDetail): TherapySummary {
  return {
    id: item.id,
    institutionId: item.institutionId,
    institutionName: item.institutionName,
    requestedBy: item.requestedBy,
    requestedByName: item.requestedByName,
    nurseId: item.nurseId,
    nurseName: item.nurseName,
    machineId: item.machineId,
    machineCode: item.machineCode,
    machineName: item.machineName,
    patientName: item.patientName,
    patientRef: item.patientRef,
    modality: item.modality,
    durationHours: item.durationHours,
    clinicalNotes: item.clinicalNotes,
    status: item.status,
    priority: item.priority,
    windowStart: item.windowStart,
    windowEnd: item.windowEnd,
    scheduledStart: item.scheduledStart,
    scheduledEnd: item.scheduledEnd,
    closingComment: item.closingComment,
    version: item.version,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    attachmentCount: item.attachments.length,
  };
}

function getCurrentUserOrThrow(): UserProfile {
  const store = ensureStore();
  const user = store.profiles.find((p) => p.id === currentUserId);
  if (!user) {
    throw createDamError('DAM_AUTH_REQUIRED');
  }
  return user;
}

export function resetDemoStore(baseDate?: Date): void {
  state = createInitialSeedSnapshot(baseDate);
  currentUserId = SEED_IDS.adminDam;
}

export function getDemoCurrentUser(): UserProfile {
  return { ...getCurrentUserOrThrow() };
}

export function setDemoCurrentUser(userId: string): ApiResult<UserProfile> {
  const store = ensureStore();
  const found = store.profiles.find((p) => p.id === userId && p.active);
  if (!found) {
    return { ok: false, error: createDamError('DAM_NOT_FOUND') };
  }
  currentUserId = found.id;
  return { ok: true, data: { ...found } };
}

export function getDemoProfiles(): UserProfile[] {
  return ensureStore().profiles.map((p) => ({ ...p }));
}

export function getDemoInstitutions(): Institution[] {
  return ensureStore().institutions.map((i) => ({ ...i }));
}

export async function demoFetchBoardData(): Promise<
  ApiResult<BoardDataSnapshot>
> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();

  const employees: BoardEmployee[] = store.profiles
    .filter((p) => p.role === 'ENFERMERO' && p.active)
    .map((p) => ({ id: p.id, fullName: p.fullName }));

  const machines: BoardMachine[] = store.machines.map((m) => ({
    id: m.id,
    code: m.code,
    name: `Máquina ${m.code}`,
    status: m.status,
  }));

  const unassignedTherapies: UnassignedTherapy[] = [];
  const scheduledTherapies: ScheduledTherapy[] = [];

  for (const t of store.therapies) {
    if (!canViewTherapy(user, t)) continue;

    if (t.status === 'SOLICITADA') {
      unassignedTherapies.push({
        id: t.id,
        patientName: t.patientName,
        location: t.institutionName,
        durationHours: t.durationHours,
        priority: t.priority,
        version: t.version,
        windowStart: t.windowStart,
        windowEnd: t.windowEnd,
      });
    } else if (
      t.nurseId &&
      t.machineId &&
      t.scheduledStart &&
      t.scheduledEnd
    ) {
      const { dateKey, startHour, endHour } = scheduledRangeToLocalDayHours(
        t.scheduledStart,
        t.scheduledEnd,
      );
      scheduledTherapies.push({
        id: t.id,
        patientName: t.patientName,
        location: t.institutionName,
        nurseId: t.nurseId,
        machineId: t.machineId,
        machineName: t.machineName ?? `Máquina ${t.machineCode ?? ''}`.trim(),
        dateKey,
        startHour,
        endHour,
        status: t.status,
        priority: t.priority,
        version: t.version,
        windowStart: t.windowStart,
        windowEnd: t.windowEnd,
      });
    }
  }

  return {
    ok: true,
    data: {
      employees,
      machines,
      unassignedTherapies,
      scheduledTherapies,
    },
  };
}

export async function demoAssignTherapy(
  input: AssignTherapyInput,
): Promise<ApiResult<AssignTherapyResult>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();

  if (user.role !== 'ADMIN_DAM') {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  const range = validateTherapyWindow(
    input.scheduledStart,
    input.scheduledEnd,
  );
  if (!range.valid) {
    return { ok: false, error: createDamError(range.code) };
  }

  const therapy = store.therapies.find((t) => t.id === input.therapyId);
  if (!therapy) {
    return { ok: false, error: createDamError('DAM_NOT_FOUND') };
  }

  if (therapy.status !== 'SOLICITADA' && therapy.status !== 'ASIGNADA') {
    return { ok: false, error: createDamError('DAM_INVALID_TRANSITION') };
  }

  if (therapy.version !== input.expectedVersion) {
    return { ok: false, error: createDamError('DAM_STALE_VERSION') };
  }

  const machine = store.machines.find(
    (m) => m.id === input.machineId && m.status === 'DISPONIBLE',
  );
  if (!machine) {
    return { ok: false, error: createDamError('DAM_MACHINE_UNAVAILABLE') };
  }

  const nurse = store.profiles.find(
    (p) => p.id === input.nurseId && p.role === 'ENFERMERO' && p.active,
  );
  if (!nurse) {
    return { ok: false, error: createDamError('DAM_INVALID_NURSE') };
  }

  const startMs = new Date(range.startIso).getTime();
  const endMs = new Date(range.endIso).getTime();

  for (const other of store.therapies) {
    if (
      other.id === therapy.id ||
      !ACTIVE_RESOURCE_STATUSES.has(other.status) ||
      !other.scheduledStart ||
      !other.scheduledEnd
    ) {
      continue;
    }

    const otherStart = new Date(other.scheduledStart).getTime();
    const otherEnd = new Date(other.scheduledEnd).getTime();
    if (!rangesOverlap(startMs, endMs, otherStart, otherEnd)) {
      continue;
    }

    if (other.nurseId === input.nurseId) {
      return { ok: false, error: createDamError('DAM_OVERLAP_NURSE') };
    }
    if (other.machineId === input.machineId) {
      return { ok: false, error: createDamError('DAM_OVERLAP_MACHINE') };
    }
  }

  const nowIso = new Date().toISOString();
  const prevStatus = therapy.status;

  therapy.nurseId = nurse.id;
  therapy.nurseName = nurse.fullName;
  therapy.machineId = machine.id;
  therapy.machineCode = machine.code;
  therapy.machineName = `Máquina ${machine.code}`;
  therapy.scheduledStart = range.startIso;
  therapy.scheduledEnd = range.endIso;
  therapy.status = 'ASIGNADA';
  therapy.version += 1;
  therapy.updatedAt = nowIso;

  therapy.events.push({
    id: generateId(),
    therapyId: therapy.id,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    eventType: 'ASSIGNMENT',
    fromStatus: prevStatus,
    toStatus: 'ASIGNADA',
    comment: `Asignada a ${nurse.fullName} con Máquina ${machine.code}.`,
    createdAt: nowIso,
  });

  return {
    ok: true,
    data: {
      therapyId: therapy.id,
      nurseId: nurse.id,
      machineId: machine.id,
      scheduledStart: range.startIso,
      scheduledEnd: range.endIso,
      status: 'ASIGNADA',
      version: therapy.version,
    },
  };
}

export async function demoFetchDoctorTherapies(): Promise<
  ApiResult<TherapySummary[]>
> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();

  if (user.role !== 'MEDICO' && user.role !== 'ADMIN_DAM') {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  const visible = store.therapies
    .filter((t) => canViewTherapy(user, t))
    .map(toSummary)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return { ok: true, data: visible };
}

export async function demoFetchNurseTherapies(): Promise<
  ApiResult<TherapyDetail[]>
> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();

  if (user.role !== 'ENFERMERO' && user.role !== 'ADMIN_DAM') {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  const visible = store.therapies
    .filter((t) => canViewTherapy(user, t))
    .map(cloneDetail);

  return { ok: true, data: visible };
}

export async function demoFetchTherapyDetail(
  therapyId: string,
): Promise<ApiResult<TherapyDetail>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();
  const therapy = store.therapies.find((t) => t.id === therapyId);

  if (!therapy) {
    return { ok: false, error: createDamError('DAM_NOT_FOUND') };
  }

  if (!canViewTherapy(user, therapy)) {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  return { ok: true, data: cloneDetail(therapy) };
}

export async function demoCreateTherapy(
  input: CreateTherapyInput,
): Promise<ApiResult<TherapyDetail>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();

  if (user.role !== 'MEDICO' || !user.institutionId) {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  const windowCheck = validateTherapyWindow(
    input.windowStart,
    input.windowEnd,
  );
  if (!windowCheck.valid) {
    return { ok: false, error: createDamError(windowCheck.code) };
  }

  const institution = store.institutions.find(
    (i) => i.id === user.institutionId,
  );
  const nowIso = new Date().toISOString();
  const id = generateId();

  const created: TherapyDetail = {
    id,
    institutionId: user.institutionId,
    institutionName: institution?.name ?? user.institutionName ?? 'Institución',
    requestedBy: user.id,
    requestedByName: user.fullName,
    nurseId: null,
    nurseName: null,
    machineId: null,
    machineCode: null,
    machineName: null,
    patientName: input.patientName.trim(),
    patientRef: input.patientRef.trim(),
    modality: input.modality,
    durationHours: input.durationHours,
    clinicalNotes: input.clinicalNotes.trim(),
    status: 'SOLICITADA',
    priority: input.priority,
    windowStart: windowCheck.startIso,
    windowEnd: windowCheck.endIso,
    scheduledStart: null,
    scheduledEnd: null,
    closingComment: null,
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
    attachmentCount: 0,
    attachments: [],
    events: [
      {
        id: generateId(),
        therapyId: id,
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        eventType: 'STATUS_CHANGE',
        fromStatus: null,
        toStatus: 'SOLICITADA',
        comment: 'Solicitud creada por médico tratante.',
        createdAt: nowIso,
      },
    ],
  };

  store.therapies.unshift(created);
  return { ok: true, data: cloneDetail(created) };
}

export async function demoUpdateTherapy(
  input: UpdateTherapyInput,
): Promise<ApiResult<TherapyDetail>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();
  const therapy = store.therapies.find((t) => t.id === input.therapyId);

  if (!therapy) {
    return { ok: false, error: createDamError('DAM_NOT_FOUND') };
  }

  if (user.role !== 'MEDICO' || user.institutionId !== therapy.institutionId) {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  if (!canEditTherapy(user, therapy)) {
    return { ok: false, error: createDamError('DAM_EDIT_LOCKED') };
  }

  if (therapy.version !== input.expectedVersion) {
    return { ok: false, error: createDamError('DAM_STALE_VERSION') };
  }

  const windowCheck = validateTherapyWindow(
    input.windowStart,
    input.windowEnd,
    { allowPast: true },
  );
  if (!windowCheck.valid) {
    return { ok: false, error: createDamError(windowCheck.code) };
  }

  const nowIso = new Date().toISOString();
  therapy.patientName = input.patientName.trim();
  therapy.patientRef = input.patientRef.trim();
  therapy.modality = input.modality;
  therapy.priority = input.priority;
  therapy.durationHours = input.durationHours;
  therapy.windowStart = windowCheck.startIso;
  therapy.windowEnd = windowCheck.endIso;
  therapy.clinicalNotes = input.clinicalNotes.trim();
  therapy.version += 1;
  therapy.updatedAt = nowIso;

  therapy.events.push({
    id: generateId(),
    therapyId: therapy.id,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    eventType: 'COMMENT',
    fromStatus: therapy.status,
    toStatus: therapy.status,
    comment: 'Orden médica actualizada antes de la asignación.',
    createdAt: nowIso,
  });

  return { ok: true, data: cloneDetail(therapy) };
}

export async function demoCancelTherapy(
  input: CancelTherapyInput,
): Promise<ApiResult<TherapyDetail>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();
  const reason = input.reason.trim();

  if (!reason) {
    return { ok: false, error: createDamError('DAM_REASON_REQUIRED') };
  }

  const therapy = store.therapies.find((t) => t.id === input.therapyId);
  if (!therapy) {
    return { ok: false, error: createDamError('DAM_NOT_FOUND') };
  }

  if (
    user.role !== 'ADMIN_DAM' &&
    !(user.role === 'MEDICO' && user.institutionId === therapy.institutionId)
  ) {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  if (!canCancelTherapy(user, therapy)) {
    return { ok: false, error: createDamError('DAM_INVALID_TRANSITION') };
  }

  const nowIso = new Date().toISOString();
  const prevStatus = therapy.status;
  therapy.status = 'CANCELADA';
  therapy.version += 1;
  therapy.updatedAt = nowIso;

  therapy.events.push({
    id: generateId(),
    therapyId: therapy.id,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    eventType: 'STATUS_CHANGE',
    fromStatus: prevStatus,
    toStatus: 'CANCELADA',
    comment: reason,
    createdAt: nowIso,
  });

  return { ok: true, data: cloneDetail(therapy) };
}

export async function demoRejectTherapy(
  input: RejectTherapyInput,
): Promise<ApiResult<TherapyDetail>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();
  const reason = input.reason.trim();

  if (!reason) {
    return { ok: false, error: createDamError('DAM_REASON_REQUIRED') };
  }

  const therapy = store.therapies.find((t) => t.id === input.therapyId);
  if (!therapy) {
    return { ok: false, error: createDamError('DAM_NOT_FOUND') };
  }

  if (user.role !== 'ADMIN_DAM') {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  if (!canRejectTherapy(user, therapy)) {
    return { ok: false, error: createDamError('DAM_INVALID_TRANSITION') };
  }

  const nowIso = new Date().toISOString();
  therapy.status = 'RECHAZADA';
  therapy.version += 1;
  therapy.updatedAt = nowIso;

  therapy.events.push({
    id: generateId(),
    therapyId: therapy.id,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    eventType: 'STATUS_CHANGE',
    fromStatus: 'SOLICITADA',
    toStatus: 'RECHAZADA',
    comment: reason,
    createdAt: nowIso,
  });

  return { ok: true, data: cloneDetail(therapy) };
}

export async function demoAdvanceTherapy(
  input: AdvanceTherapyInput,
): Promise<ApiResult<TherapyDetail>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();
  const therapy = store.therapies.find((t) => t.id === input.therapyId);

  if (!therapy) {
    return { ok: false, error: createDamError('DAM_NOT_FOUND') };
  }

  if (user.role !== 'ENFERMERO' || therapy.nurseId !== user.id) {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  const nextStatus = getNextNurseStatus(therapy.status);
  if (!nextStatus || !canAdvanceTherapy(user, therapy)) {
    return { ok: false, error: createDamError('DAM_INVALID_TRANSITION') };
  }

  const comment = input.comment?.trim() ?? '';
  if (nextStatus === 'FINALIZADA' && !comment) {
    return { ok: false, error: createDamError('DAM_COMMENT_REQUIRED') };
  }

  const nowIso = new Date().toISOString();
  const prevStatus = therapy.status;
  therapy.status = nextStatus;
  therapy.version += 1;
  therapy.updatedAt = nowIso;

  therapy.events.push({
    id: generateId(),
    therapyId: therapy.id,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    eventType: 'STATUS_CHANGE',
    fromStatus: prevStatus,
    toStatus: nextStatus,
    comment: comment || null,
    createdAt: nowIso,
  });

  return { ok: true, data: cloneDetail(therapy) };
}

export async function demoAddTherapyComment(
  input: AddTherapyCommentInput,
): Promise<ApiResult<TherapyDetail>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();
  const comment = input.comment.trim();

  if (!comment) {
    return { ok: false, error: createDamError('DAM_COMMENT_REQUIRED') };
  }

  const therapy = store.therapies.find((t) => t.id === input.therapyId);
  if (!therapy) {
    return { ok: false, error: createDamError('DAM_NOT_FOUND') };
  }

  if (user.role !== 'ENFERMERO' || therapy.nurseId !== user.id) {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  if (!canAddNurseComment(user, therapy)) {
    return { ok: false, error: createDamError('DAM_INVALID_TRANSITION') };
  }

  const nowIso = new Date().toISOString();
  therapy.updatedAt = nowIso;
  therapy.events.push({
    id: generateId(),
    therapyId: therapy.id,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    eventType: 'COMMENT',
    fromStatus: therapy.status,
    toStatus: therapy.status,
    comment,
    createdAt: nowIso,
  });

  return { ok: true, data: cloneDetail(therapy) };
}

export async function demoConfirmTherapy(
  input: ConfirmTherapyInput,
): Promise<ApiResult<TherapyDetail>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();
  const comment = input.comment.trim();

  if (!comment) {
    return { ok: false, error: createDamError('DAM_COMMENT_REQUIRED') };
  }

  const therapy = store.therapies.find((t) => t.id === input.therapyId);
  if (!therapy) {
    return { ok: false, error: createDamError('DAM_NOT_FOUND') };
  }

  if (user.role !== 'MEDICO' || user.institutionId !== therapy.institutionId) {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  if (!canConfirmTherapy(user, therapy)) {
    return { ok: false, error: createDamError('DAM_INVALID_TRANSITION') };
  }

  const nowIso = new Date().toISOString();
  therapy.status = 'CONFIRMADA';
  therapy.closingComment = comment;
  therapy.version += 1;
  therapy.updatedAt = nowIso;

  therapy.events.push({
    id: generateId(),
    therapyId: therapy.id,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    eventType: 'STATUS_CHANGE',
    fromStatus: 'FINALIZADA',
    toStatus: 'CONFIRMADA',
    comment,
    createdAt: nowIso,
  });

  return { ok: true, data: cloneDetail(therapy) };
}

export async function demoUploadAttachment(
  input: UploadAttachmentInput,
): Promise<ApiResult<TherapyAttachment>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();
  const validation = validateAttachmentFile(input.file);

  if (!validation.valid) {
    return { ok: false, error: createDamError(validation.code) };
  }

  const therapy = store.therapies.find((t) => t.id === input.therapyId);
  if (!therapy) {
    return { ok: false, error: createDamError('DAM_NOT_FOUND') };
  }

  if (user.role !== 'MEDICO' || user.institutionId !== therapy.institutionId) {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  if (!canUploadAttachment(user, therapy)) {
    return { ok: false, error: createDamError('DAM_EDIT_LOCKED') };
  }

  const id = generateId();
  const nowIso = new Date().toISOString();
  const demoObjectUrl =
    typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
      ? URL.createObjectURL(input.file)
      : undefined;

  const attachment: TherapyAttachment = {
    id,
    therapyId: therapy.id,
    uploadedBy: user.id,
    uploadedByName: user.fullName,
    fileName: input.file.name,
    storagePath: `${therapy.id}/${id}-${input.file.name}`,
    mimeType: input.file.type || 'application/octet-stream',
    sizeBytes: input.file.size,
    createdAt: nowIso,
    demoObjectUrl,
  };

  therapy.attachments.push(attachment);
  therapy.attachmentCount = therapy.attachments.length;
  therapy.updatedAt = nowIso;
  therapy.events.push({
    id: generateId(),
    therapyId: therapy.id,
    actorId: user.id,
    actorName: user.fullName,
    actorRole: user.role,
    eventType: 'ATTACHMENT',
    fromStatus: therapy.status,
    toStatus: therapy.status,
    comment: `Examen adjunto: ${input.file.name}`,
    createdAt: nowIso,
  });

  return { ok: true, data: { ...attachment } };
}

export async function demoListAttachments(
  therapyId: string,
): Promise<ApiResult<TherapyAttachment[]>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();
  const therapy = store.therapies.find((t) => t.id === therapyId);

  if (!therapy) {
    return { ok: false, error: createDamError('DAM_NOT_FOUND') };
  }

  if (!canViewTherapy(user, therapy)) {
    return { ok: false, error: createDamError('DAM_FORBIDDEN') };
  }

  return {
    ok: true,
    data: therapy.attachments.map((att) => ({ ...att })),
  };
}

export async function demoGetAttachmentUrl(
  storagePath: string,
): Promise<ApiResult<string>> {
  const store = ensureStore();
  const user = getCurrentUserOrThrow();

  for (const therapy of store.therapies) {
    const attachment = therapy.attachments.find(
      (att) => att.storagePath === storagePath,
    );
    if (attachment) {
      if (!canViewTherapy(user, therapy)) {
        return { ok: false, error: createDamError('DAM_FORBIDDEN') };
      }
      if (attachment.demoObjectUrl) {
        return { ok: true, data: attachment.demoObjectUrl };
      }
      const content = `Archivo demo DAM\nNombre: ${attachment.fileName}\nTipo: ${attachment.mimeType}\nTamaño: ${attachment.sizeBytes} bytes`;
      const dataUrl = `data:text/plain;charset=utf-8,${encodeURIComponent(content)}`;
      return { ok: true, data: dataUrl };
    }
  }

  return { ok: false, error: createDamError('DAM_NOT_FOUND') };
}
