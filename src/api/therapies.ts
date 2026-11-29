import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '../lib/supabase';
import type {
  BoardEmployee,
  BoardMachine,
  MachineStatus,
  ScheduledTherapy,
  TherapyPriority,
  TherapyStatus,
  UnassignedTherapy,
} from '../types/board';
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

interface TherapyRow {
  id: string;
  nurse_id: string | null;
  machine_id: string | null;
  status: TherapyStatus;
  priority: TherapyPriority;
  window_start: string;
  window_end: string;
  scheduled_start: string | null;
  scheduled_end: string | null;
  version: number;
  patient_name?: string | null;
  duration_hours?: number | null;
  institutions?: { name: string } | { name: string }[] | null;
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

function resolveInstitutionName(
  relation: TherapyRow['institutions'],
): string {
  if (!relation) return 'Sin institución';
  if (Array.isArray(relation)) {
    return relation[0]?.name ?? 'Sin institución';
  }
  return relation.name || 'Sin institución';
}

function isoToDecimalHour(iso: string): number {
  const d = new Date(iso);
  return d.getHours() + d.getMinutes() / 60;
}

/**
 * Obtiene del servidor (Supabase) los enfermeros activos, máquinas y terapias
 * necesarias para poblar el tablero de despacho.
 */
export async function fetchBoardData(
  client?: SupabaseClient,
): Promise<ApiResult<BoardDataSnapshot>> {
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
          'id, nurse_id, machine_id, status, priority, window_start, window_end, scheduled_start, scheduled_end, version, institutions(name)',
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
        });
      } else if (
        row.nurse_id &&
        row.machine_id &&
        row.scheduled_start &&
        row.scheduled_end
      ) {
        const machine = machineById.get(row.machine_id);
        scheduledTherapies.push({
          id: row.id,
          patientName,
          location,
          nurseId: row.nurse_id,
          machineId: row.machine_id,
          machineName: machine?.name ?? 'Máquina',
          startHour: isoToDecimalHour(row.scheduled_start),
          endHour: isoToDecimalHour(row.scheduled_end),
          status: row.status,
          priority: row.priority,
          version: row.version,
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
 * (RPC `assign_therapy` en `poc/schema.sql`).
 * Solo permitido para usuarios con rol `ADMIN_DAM`, con control optimista por versión.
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
