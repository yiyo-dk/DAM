import type { SupabaseClient } from '@supabase/supabase-js';
import { validateTherapyWindow } from '../domain/therapyRules';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import type {
  BoardEmployee,
  BoardMachine,
  MachineStatus,
  ScheduledTherapy,
  TherapyPriority,
  TherapyStatus,
  UnassignedTherapy,
} from '../types/board';
import type {
  AddTherapyCommentInput,
  AdvanceTherapyInput,
  CancelTherapyInput,
  ConfirmTherapyInput,
  CreateTherapyInput,
  RejectTherapyInput,
  TherapyAttachment,
  TherapyDetail,
  TherapyEvent,
  TherapyEventType,
  TherapyModality,
  TherapySummary,
  UpdateTherapyInput,
  UserRole,
} from '../types/therapy';
import {
  demoAddTherapyComment,
  demoAdvanceTherapy,
  demoAssignTherapy,
  demoCancelTherapy,
  demoConfirmTherapy,
  demoCreateTherapy,
  demoFetchBoardData,
  demoFetchDoctorTherapies,
  demoFetchNurseTherapies,
  demoFetchTherapyDetail,
  demoRejectTherapy,
  demoUpdateTherapy,
} from './demoStore';
import { scheduledRangeToLocalDayHours } from '../utils/date';
import { createDamError, parseDamError, type DamApiError } from './errors';

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: DamApiError };

export interface BoardDataSnapshot {
  employees: BoardEmployee[];
  machines: BoardMachine[];
  unassignedTherapies: UnassignedTherapy[];
  scheduledTherapies: ScheduledTherapy[];
}

export interface AssignTherapyInput {
  therapyId: string;
  nurseId: string;
  machineId: string;
  scheduledStart: Date | string;
  scheduledEnd: Date | string;
  expectedVersion: number;
}

export interface AssignTherapyResult {
  therapyId: string;
  nurseId: string;
  machineId: string;
  scheduledStart: string;
  scheduledEnd: string;
  status: 'ASIGNADA';
  version: number;
}

interface ProfileRow {
  id: string;
  full_name: string;
}

interface MachineRow {
  id: string;
  code: string;
  status: MachineStatus;
}

interface RelationNameRow {
  name?: string | null;
  full_name?: string | null;
  role?: UserRole | null;
  code?: string | null;
}

type RelationValue = RelationNameRow | RelationNameRow[] | null | undefined;

interface TherapyRow {
  id: string;
  institution_id: string;
  requested_by: string;
  nurse_id: string | null;
  machine_id: string | null;
  status: TherapyStatus;
  priority: TherapyPriority;
  window_start: string;
  window_end: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  closing_comment: string | null;
  version: number;
  created_at: string;
  updated_at?: string | null;
  patient_name?: string | null;
  patient_ref?: string | null;
  modality?: TherapyModality | null;
  duration_hours?: number | null;
  clinical_notes?: string | null;
  institutions?: RelationValue;
  requester?: RelationValue;
  nurse?: RelationValue;
  machines?: RelationValue;
  attachments?: AttachmentRow[] | { count: number }[] | null;
  therapy_events?: TherapyEventRow[] | null;
}

interface AttachmentRow {
  id: string;
  therapy_id: string;
  uploaded_by: string;
  file_name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
  uploader?: RelationValue;
}

interface TherapyEventRow {
  id: string;
  therapy_id: string;
  actor_id: string;
  event_type: TherapyEventType;
  from_status: TherapyStatus | null;
  to_status: TherapyStatus | null;
  comment: string | null;
  created_at: string;
  actor?: RelationValue;
}

const THERAPY_DETAIL_SELECT = `
  id,
  institution_id,
  requested_by,
  nurse_id,
  machine_id,
  patient_name,
  patient_ref,
  modality,
  duration_hours,
  clinical_notes,
  status,
  priority,
  window_start,
  window_end,
  scheduled_start,
  scheduled_end,
  closing_comment,
  version,
  created_at,
  updated_at,
  institutions(name),
  requester:profiles!therapies_requested_by_fkey(full_name),
  nurse:profiles!therapies_nurse_id_fkey(full_name),
  machines(code),
  attachments(id, therapy_id, uploaded_by, file_name, storage_path, mime_type, size_bytes, created_at, uploader:profiles!attachments_uploaded_by_fkey(full_name)),
  therapy_events(id, therapy_id, actor_id, event_type, from_status, to_status, comment, created_at, actor:profiles!therapy_events_actor_id_fkey(full_name, role))
`;

function shouldUseDemo(client?: SupabaseClient): boolean {
  return !client && !isSupabaseConfigured();
}

function toIsoTimestamp(value: Date | string): string | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString();
}

function validateTimeRange(
  start: Date | string,
  end: Date | string,
): { startIso: string; endIso: string } | null {
  const startIso = toIsoTimestamp(start);
  const endIso = toIsoTimestamp(end);
  if (!startIso || !endIso) {
    return null;
  }
  if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
    return null;
  }
  return { startIso, endIso };
}

function pickFirst(relation: RelationValue): RelationNameRow | null {
  if (!relation) return null;
  if (Array.isArray(relation)) {
    return relation[0] ?? null;
  }
  return relation;
}

function resolveInstitutionName(relation: RelationValue): string {
  return pickFirst(relation)?.name?.trim() || 'Sin institución';
}

function computeDurationHours(row: TherapyRow): number {
  if (typeof row.duration_hours === 'number' && row.duration_hours > 0) {
    return row.duration_hours;
  }
  if (row.scheduled_start && row.scheduled_end) {
    const diffHours =
      (new Date(row.scheduled_end).getTime() -
        new Date(row.scheduled_start).getTime()) /
      3_600_000;
    if (diffHours > 0) return Number(diffHours.toFixed(1));
  }
  return 2;
}

function mapAttachmentRow(row: AttachmentRow): TherapyAttachment {
  return {
    id: row.id,
    therapyId: row.therapy_id,
    uploadedBy: row.uploaded_by,
    uploadedByName: pickFirst(row.uploader)?.full_name ?? undefined,
    fileName: row.file_name,
    storagePath: row.storage_path,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at,
  };
}

function mapEventRow(row: TherapyEventRow): TherapyEvent {
  const actor = pickFirst(row.actor);
  return {
    id: row.id,
    therapyId: row.therapy_id,
    actorId: row.actor_id,
    actorName: actor?.full_name ?? 'Usuario DAM',
    actorRole: actor?.role ?? undefined,
    eventType: row.event_type,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    comment: row.comment,
    createdAt: row.created_at,
  };
}

function mapTherapySummary(row: TherapyRow): TherapySummary {
  const machineCode = pickFirst(row.machines)?.code ?? null;
  const attachmentCount = Array.isArray(row.attachments)
    ? row.attachments.reduce((acc, item) => {
        if ('count' in item && typeof item.count === 'number') {
          return acc + item.count;
        }
        return acc + 1;
      }, 0)
    : 0;

  return {
    id: row.id,
    institutionId: row.institution_id,
    institutionName: resolveInstitutionName(row.institutions),
    requestedBy: row.requested_by,
    requestedByName: pickFirst(row.requester)?.full_name ?? 'Médico tratante',
    nurseId: row.nurse_id,
    nurseName: row.nurse_id
      ? (pickFirst(row.nurse)?.full_name ?? 'Enfermero asignado')
      : null,
    machineId: row.machine_id,
    machineCode,
    machineName: machineCode ? `Máquina ${machineCode}` : null,
    patientName:
      row.patient_name?.trim() || `Orden #${row.id.slice(0, 6).toUpperCase()}`,
    patientRef: row.patient_ref?.trim() || 'Sin referencia',
    modality: row.modality ?? 'HEMODIALISIS',
    durationHours: computeDurationHours(row),
    clinicalNotes: row.clinical_notes ?? '',
    status: row.status,
    priority: row.priority,
    windowStart: row.window_start,
    windowEnd: row.window_end,
    scheduledStart: row.scheduled_start,
    scheduledEnd: row.scheduled_end,
    closingComment: row.closing_comment,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
    attachmentCount,
  };
}

function mapTherapyDetail(row: TherapyRow): TherapyDetail {
  const summary = mapTherapySummary(row);
  const rawAttachments = Array.isArray(row.attachments)
    ? (row.attachments.filter((item) => 'file_name' in item) as AttachmentRow[])
    : [];
  const attachments = rawAttachments.map(mapAttachmentRow);
  const events = (row.therapy_events ?? [])
    .map(mapEventRow)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return {
    ...summary,
    attachmentCount: attachments.length,
    attachments,
    events,
  };
}

/**
 * Obtiene del servidor (Supabase) o del modo demo local los enfermeros activos,
 * máquinas y terapias necesarias para poblar el tablero de despacho.
 */
export async function fetchBoardData(
  client?: SupabaseClient,
): Promise<ApiResult<BoardDataSnapshot>> {
  if (shouldUseDemo(client)) {
    return demoFetchBoardData();
  }

  try {
    const supabase = client ?? getSupabaseClient();

    const [profilesRes, machinesRes, therapiesRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, full_name')
        .eq('role', 'ENFERMERO')
        .eq('active', true)
        .order('full_name'),
      supabase.from('machines').select('id, code, status').order('code'),
      supabase
        .from('therapies')
        .select(
          'id, nurse_id, machine_id, status, priority, window_start, window_end, scheduled_start, scheduled_end, version, patient_name, duration_hours, institutions(name)',
        )
        .order('created_at', { ascending: true }),
    ]);

    if (profilesRes.error) {
      return { ok: false, error: parseDamError(profilesRes.error) };
    }
    if (machinesRes.error) {
      return { ok: false, error: parseDamError(machinesRes.error) };
    }
    if (therapiesRes.error) {
      return { ok: false, error: parseDamError(therapiesRes.error) };
    }

    const employees: BoardEmployee[] = (
      (profilesRes.data ?? []) as ProfileRow[]
    ).map((row) => ({
      id: row.id,
      fullName: row.full_name,
    }));

    const machines: BoardMachine[] = (
      (machinesRes.data ?? []) as MachineRow[]
    ).map((row) => ({
      id: row.id,
      code: row.code,
      name: `Máquina ${row.code}`,
      status: row.status,
    }));

    const machineById = new Map(machines.map((m) => [m.id, m]));

    const unassignedTherapies: UnassignedTherapy[] = [];
    const scheduledTherapies: ScheduledTherapy[] = [];

    for (const row of (therapiesRes.data ?? []) as TherapyRow[]) {
      const patientName =
        row.patient_name?.trim() ||
        `Orden #${row.id.slice(0, 6).toUpperCase()}`;
      const location = resolveInstitutionName(row.institutions);

      if (row.status === 'SOLICITADA') {
        unassignedTherapies.push({
          id: row.id,
          patientName,
          location,
          durationHours:
            typeof row.duration_hours === 'number' && row.duration_hours > 0
              ? row.duration_hours
              : 2,
          priority: row.priority,
          version: row.version,
          windowStart: row.window_start,
          windowEnd: row.window_end,
        });
      } else if (
        row.nurse_id &&
        row.machine_id &&
        row.scheduled_start &&
        row.scheduled_end
      ) {
        const machine = machineById.get(row.machine_id);
        const { dateKey, startHour, endHour } = scheduledRangeToLocalDayHours(
          row.scheduled_start,
          row.scheduled_end,
        );
        scheduledTherapies.push({
          id: row.id,
          patientName,
          location,
          nurseId: row.nurse_id,
          machineId: row.machine_id,
          machineName: machine?.name ?? 'Máquina',
          dateKey,
          startHour,
          endHour,
          status: row.status,
          priority: row.priority,
          version: row.version,
          windowStart: row.window_start,
          windowEnd: row.window_end,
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
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

/**
 * Asigna o reasigna una terapia a un enfermero, máquina y bloque horario
 * (RPC `assign_therapy`). Solo permitido para `ADMIN_DAM`.
 */
export async function assignTherapy(
  input: AssignTherapyInput,
  client?: SupabaseClient,
): Promise<ApiResult<AssignTherapyResult>> {
  const range = validateTimeRange(input.scheduledStart, input.scheduledEnd);
  if (!range) {
    return { ok: false, error: createDamError('DAM_INVALID_TIME_RANGE') };
  }

  if (new Date(range.startIso).getTime() < Date.now() - 60_000) {
    return { ok: false, error: createDamError('DAM_PAST_TIME') };
  }

  if (shouldUseDemo(client)) {
    return demoAssignTherapy(input);
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { error } = await supabase.rpc('assign_therapy', {
      p_id: input.therapyId,
      p_nurse: input.nurseId,
      p_machine: input.machineId,
      p_start: range.startIso,
      p_end: range.endIso,
      p_expected_version: input.expectedVersion,
    });

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    return {
      ok: true,
      data: {
        therapyId: input.therapyId,
        nurseId: input.nurseId,
        machineId: input.machineId,
        scheduledStart: range.startIso,
        scheduledEnd: range.endIso,
        status: 'ASIGNADA',
        version: input.expectedVersion + 1,
      },
    };
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function fetchDoctorTherapies(
  client?: SupabaseClient,
): Promise<ApiResult<TherapySummary[]>> {
  if (shouldUseDemo(client)) {
    return demoFetchDoctorTherapies();
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { data, error } = await supabase
      .from('therapies')
      .select(
        `
        id,
        institution_id,
        requested_by,
        nurse_id,
        machine_id,
        patient_name,
        patient_ref,
        modality,
        duration_hours,
        clinical_notes,
        status,
        priority,
        window_start,
        window_end,
        scheduled_start,
        scheduled_end,
        closing_comment,
        version,
        created_at,
        updated_at,
        institutions(name),
        requester:profiles!therapies_requested_by_fkey(full_name),
        nurse:profiles!therapies_nurse_id_fkey(full_name),
        machines(code),
        attachments(count)
      `,
      )
      .order('created_at', { ascending: false });

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    const items = ((data ?? []) as TherapyRow[]).map(mapTherapySummary);
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function fetchNurseTherapies(
  client?: SupabaseClient,
): Promise<ApiResult<TherapyDetail[]>> {
  if (shouldUseDemo(client)) {
    return demoFetchNurseTherapies();
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { data, error } = await supabase
      .from('therapies')
      .select(THERAPY_DETAIL_SELECT)
      .order('scheduled_start', { ascending: true, nullsFirst: false });

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    const items = ((data ?? []) as TherapyRow[]).map(mapTherapyDetail);
    return { ok: true, data: items };
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function fetchTherapyDetail(
  therapyId: string,
  client?: SupabaseClient,
): Promise<ApiResult<TherapyDetail>> {
  if (shouldUseDemo(client)) {
    return demoFetchTherapyDetail(therapyId);
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { data, error } = await supabase
      .from('therapies')
      .select(THERAPY_DETAIL_SELECT)
      .eq('id', therapyId)
      .maybeSingle();

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    if (!data) {
      return { ok: false, error: createDamError('DAM_NOT_FOUND') };
    }

    return { ok: true, data: mapTherapyDetail(data as TherapyRow) };
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function createTherapy(
  input: CreateTherapyInput,
  client?: SupabaseClient,
): Promise<ApiResult<TherapyDetail>> {
  const windowCheck = validateTherapyWindow(input.windowStart, input.windowEnd);
  if (!windowCheck.valid) {
    return { ok: false, error: createDamError(windowCheck.code) };
  }

  if (shouldUseDemo(client)) {
    return demoCreateTherapy(input);
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { data, error } = await supabase.rpc('create_therapy', {
      p_patient_name: input.patientName.trim(),
      p_patient_ref: input.patientRef.trim(),
      p_modality: input.modality,
      p_priority: input.priority,
      p_duration_hours: input.durationHours,
      p_window_start: windowCheck.startIso,
      p_window_end: windowCheck.endIso,
      p_clinical_notes: input.clinicalNotes.trim(),
    });

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    const createdId = String(data);
    return fetchTherapyDetail(createdId, supabase);
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function updateTherapy(
  input: UpdateTherapyInput,
  client?: SupabaseClient,
): Promise<ApiResult<TherapyDetail>> {
  const windowCheck = validateTherapyWindow(
    input.windowStart,
    input.windowEnd,
    { allowPast: true },
  );
  if (!windowCheck.valid) {
    return { ok: false, error: createDamError(windowCheck.code) };
  }

  if (shouldUseDemo(client)) {
    return demoUpdateTherapy(input);
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { error } = await supabase.rpc('update_therapy', {
      p_id: input.therapyId,
      p_patient_name: input.patientName.trim(),
      p_patient_ref: input.patientRef.trim(),
      p_modality: input.modality,
      p_priority: input.priority,
      p_duration_hours: input.durationHours,
      p_window_start: windowCheck.startIso,
      p_window_end: windowCheck.endIso,
      p_clinical_notes: input.clinicalNotes.trim(),
      p_expected_version: input.expectedVersion,
    });

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    return fetchTherapyDetail(input.therapyId, supabase);
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function cancelTherapy(
  input: CancelTherapyInput,
  client?: SupabaseClient,
): Promise<ApiResult<TherapyDetail>> {
  const reason = input.reason.trim();
  if (!reason) {
    return { ok: false, error: createDamError('DAM_REASON_REQUIRED') };
  }

  if (shouldUseDemo(client)) {
    return demoCancelTherapy({ therapyId: input.therapyId, reason });
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { error } = await supabase.rpc('cancel_therapy', {
      p_id: input.therapyId,
      p_reason: reason,
    });

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    return fetchTherapyDetail(input.therapyId, supabase);
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function rejectTherapy(
  input: RejectTherapyInput,
  client?: SupabaseClient,
): Promise<ApiResult<TherapyDetail>> {
  const reason = input.reason.trim();
  if (!reason) {
    return { ok: false, error: createDamError('DAM_REASON_REQUIRED') };
  }

  if (shouldUseDemo(client)) {
    return demoRejectTherapy({ therapyId: input.therapyId, reason });
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { error } = await supabase.rpc('reject_therapy', {
      p_id: input.therapyId,
      p_reason: reason,
    });

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    return fetchTherapyDetail(input.therapyId, supabase);
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function advanceTherapy(
  input: AdvanceTherapyInput,
  client?: SupabaseClient,
): Promise<ApiResult<TherapyDetail>> {
  if (shouldUseDemo(client)) {
    return demoAdvanceTherapy(input);
  }

  const trimmedComment = input.comment?.trim();

  try {
    const supabase = client ?? getSupabaseClient();
    const { error } = await supabase.rpc('advance_therapy', {
      p_id: input.therapyId,
      p_comment: trimmedComment && trimmedComment.length > 0 ? trimmedComment : null,
    });

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    return fetchTherapyDetail(input.therapyId, supabase);
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function addTherapyComment(
  input: AddTherapyCommentInput,
  client?: SupabaseClient,
): Promise<ApiResult<TherapyDetail>> {
  const comment = input.comment.trim();
  if (!comment) {
    return { ok: false, error: createDamError('DAM_COMMENT_REQUIRED') };
  }

  if (shouldUseDemo(client)) {
    return demoAddTherapyComment({ therapyId: input.therapyId, comment });
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { error } = await supabase.rpc('add_therapy_comment', {
      p_id: input.therapyId,
      p_comment: comment,
    });

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    return fetchTherapyDetail(input.therapyId, supabase);
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function confirmTherapy(
  input: ConfirmTherapyInput,
  client?: SupabaseClient,
): Promise<ApiResult<TherapyDetail>> {
  const comment = input.comment.trim();
  if (!comment) {
    return { ok: false, error: createDamError('DAM_COMMENT_REQUIRED') };
  }

  if (shouldUseDemo(client)) {
    return demoConfirmTherapy({ therapyId: input.therapyId, comment });
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { error } = await supabase.rpc('confirm_therapy', {
      p_id: input.therapyId,
      p_comment: comment,
    });

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    return fetchTherapyDetail(input.therapyId, supabase);
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}
