import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import type {
  ActiveDragItem,
  AssignModalRequest,
  BoardEmployee,
  BoardMachine,
  ScheduledTherapy,
  UnassignedTherapy,
} from '../../../types/board';
import {
  addDaysToKey,
  formatCalendarDate,
  formatRequestedWindowHint,
  formatTherapyTimeRange,
  isValidIsoDate,
  parseIsoDate,
} from '../../../utils/date';
import {
  evaluateSlotAvailability,
  getEarliestAssignableStartHour,
  isSlotInPast,
  rangesOverlap,
} from '../../../utils/slotValidation';
import styles from './ContextAssignModal.module.css';

export interface ContextAssignModalProps {
  request: AssignModalRequest | null;
  unassignedTherapies: UnassignedTherapy[];
  employees: BoardEmployee[];
  machines: BoardMachine[];
  scheduledTherapies: ScheduledTherapy[];
  todayDateKey: string;
  startHourMin: number;
  endHourMax: number;
  currentDecimalHour: number;
  onConfirm: (selection: {
    sourceItem: ActiveDragItem;
    dateKey: string;
    nurseId: string;
    machineId: string;
    startHour: number;
  }) => void;
  onClose: () => void;
}

function getDuration(item: ActiveDragItem | null): number {
  if (!item) return 2;
  return item.kind === 'unassigned'
    ? item.therapy.durationHours
    : item.therapy.endHour - item.therapy.startHour;
}

function resolveDefaultDateKey(params: {
  candidateDateKey: string;
  todayDateKey: string;
  currentDecimalHour: number;
  startHourMin: number;
  endHourMax: number;
  durationHours: number;
}): string {
  const {
    candidateDateKey,
    todayDateKey,
    currentDecimalHour,
    startHourMin,
    endHourMax,
    durationHours,
  } = params;

  const candidateEarliest = getEarliestAssignableStartHour({
    targetDateKey: candidateDateKey,
    todayDateKey,
    currentDecimalHour,
    startHourMin,
    endHourMax,
    durationHours,
  });
  if (candidateEarliest !== null) {
    return candidateDateKey;
  }

  const todayEarliest = getEarliestAssignableStartHour({
    targetDateKey: todayDateKey,
    todayDateKey,
    currentDecimalHour,
    startHourMin,
    endHourMax,
    durationHours,
  });
  if (todayEarliest !== null) {
    return todayDateKey;
  }

  return addDaysToKey(todayDateKey, 1);
}

export function ContextAssignModal({
  request,
  unassignedTherapies,
  employees,
  machines,
  scheduledTherapies,
  todayDateKey,
  startHourMin,
  endHourMax,
  currentDecimalHour,
  onConfirm,
  onClose,
}: ContextAssignModalProps) {
  const titleId = useId();
  const firstFocusRef = useRef<HTMLSelectElement | HTMLInputElement | null>(
    null,
  );

  const [selectedUnassignedId, setSelectedUnassignedId] = useState<string>('');
  const [dateKey, setDateKey] = useState<string>(todayDateKey);
  const [nurseId, setNurseId] = useState<string>('');
  const [startHour, setStartHour] = useState<number>(startHourMin);
  const [machineId, setMachineId] = useState<string>('');

  const isSlotMode = request?.mode === 'slot';

  const activeSourceItem: ActiveDragItem | null = useMemo(() => {
    if (!request) return null;
    if (request.mode === 'therapy') {
      return request.target;
    }
    const chosen =
      unassignedTherapies.find((t) => t.id === selectedUnassignedId) ??
      unassignedTherapies[0];
    return chosen ? { kind: 'unassigned', therapy: chosen } : null;
  }, [request, unassignedTherapies, selectedUnassignedId]);

  useEffect(() => {
    if (!request) return;

    const initialSource: ActiveDragItem | null =
      request.mode === 'therapy'
        ? request.target
        : unassignedTherapies[0]
          ? { kind: 'unassigned', therapy: unassignedTherapies[0] }
          : null;

    if (!initialSource) return;

    const durationHours = getDuration(initialSource);
    const maxStart = Math.max(startHourMin, endHourMax - durationHours);

    const candidateDateKey =
      request.mode === 'slot'
        ? request.prefill.dateKey
        : request.target.kind === 'scheduled'
          ? request.target.therapy.dateKey
          : (request.preferredDateKey ?? todayDateKey);

    const nextDateKey = resolveDefaultDateKey({
      candidateDateKey,
      todayDateKey,
      currentDecimalHour,
      startHourMin,
      endHourMax,
      durationHours,
    });

    const nextNurseId =
      request.mode === 'slot'
        ? (request.prefill.nurseId ?? employees[0]?.id ?? '')
        : request.target.kind === 'scheduled'
          ? request.target.therapy.nurseId
          : (employees[0]?.id ?? '');

    const earliestValid =
      getEarliestAssignableStartHour({
        targetDateKey: nextDateKey,
        todayDateKey,
        currentDecimalHour,
        startHourMin,
        endHourMax,
        durationHours,
      }) ?? startHourMin;

    let nextStartHour = earliestValid;
    if (
      request.mode === 'slot' &&
      typeof request.prefill.startHour === 'number' &&
      nextDateKey === request.prefill.dateKey
    ) {
      const clamped = Math.max(
        startHourMin,
        Math.min(maxStart, request.prefill.startHour),
      );
      if (
        !isSlotInPast(clamped, nextDateKey, todayDateKey, currentDecimalHour)
      ) {
        nextStartHour = clamped;
      }
    } else if (
      request.mode === 'therapy' &&
      request.target.kind === 'scheduled' &&
      request.target.therapy.dateKey === nextDateKey
    ) {
      const existingStart = Math.max(
        startHourMin,
        Math.min(maxStart, request.target.therapy.startHour),
      );
      if (
        !isSlotInPast(
          existingStart,
          nextDateKey,
          todayDateKey,
          currentDecimalHour,
        )
      ) {
        nextStartHour = existingStart;
      }
    } else {
      // Buscar el primer bloque libre para el enfermero elegido en esa fecha
      for (let slot = earliestValid; slot <= maxStart; slot += 0.5) {
        const check = evaluateSlotAvailability({
          therapyId: initialSource.therapy.id,
          nurseId: nextNurseId,
          startHour: slot,
          endHour: slot + durationHours,
          targetDateKey: nextDateKey,
          todayDateKey,
          currentDecimalHour,
          scheduledTherapies,
          machines,
        });
        if (check.valid) {
          nextStartHour = slot;
          break;
        }
      }
    }

    const initialCheck = evaluateSlotAvailability({
      therapyId: initialSource.therapy.id,
      nurseId: nextNurseId,
      startHour: nextStartHour,
      endHour: nextStartHour + durationHours,
      targetDateKey: nextDateKey,
      todayDateKey,
      currentDecimalHour,
      scheduledTherapies,
      machines,
    });

    const preferredScheduledMachine =
      initialSource.kind === 'scheduled'
        ? initialCheck.availableMachines.find(
            (m) => m.id === initialSource.therapy.machineId,
          )?.id
        : undefined;

    const nextMachineId =
      preferredScheduledMachine ??
      initialCheck.recommendedMachine?.id ??
      (initialSource.kind === 'scheduled'
        ? initialSource.therapy.machineId
        : (machines.find((m) => m.status === 'DISPONIBLE')?.id ?? ''));

    if (request.mode === 'slot' && unassignedTherapies[0]) {
      setSelectedUnassignedId(unassignedTherapies[0].id);
    }
    setDateKey(nextDateKey);
    setNurseId(nextNurseId);
    setStartHour(nextStartHour);
    setMachineId(nextMachineId);

    window.requestAnimationFrame(() => {
      firstFocusRef.current?.focus();
    });
    // Solo reinicializar cuando se abre una nueva solicitud de modal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  useEffect(() => {
    if (!request) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [request, onClose]);

  if (!request || !activeSourceItem) return null;

  const durationHours = getDuration(activeSourceItem);
  const therapyId = activeSourceItem.therapy.id;
  const maxStart = endHourMax - durationHours;
  const timeSlots: number[] = [];
  for (let h = startHourMin; h <= maxStart; h += 0.5) {
    timeSlots.push(h);
  }

  const effectiveStartHour = Math.max(
    startHourMin,
    Math.min(maxStart, startHour),
  );
  const endHour = effectiveStartHour + durationHours;

  const earliestOnDate = getEarliestAssignableStartHour({
    targetDateKey: dateKey,
    todayDateKey,
    currentDecimalHour,
    startHourMin,
    endHourMax,
    durationHours,
  });

  const dayScheduledTherapies = scheduledTherapies.filter(
    (t) => t.dateKey === dateKey,
  );

  const liveValidation = evaluateSlotAvailability({
    therapyId,
    nurseId,
    startHour: effectiveStartHour,
    endHour,
    targetDateKey: dateKey,
    todayDateKey,
    currentDecimalHour,
    scheduledTherapies,
    machines,
    preferredMachineId: machineId || undefined,
  });

  const tomorrowDateKey = addDaysToKey(todayDateKey, 1);
  const plusTwoDateKey = addDaysToKey(todayDateKey, 2);

  function syncBestMachine(
    nextDate: string,
    nextNurse: string,
    nextStart: number,
    nextDuration: number,
    nextTherapyId: string,
  ) {
    const check = evaluateSlotAvailability({
      therapyId: nextTherapyId,
      nurseId: nextNurse,
      startHour: nextStart,
      endHour: nextStart + nextDuration,
      targetDateKey: nextDate,
      todayDateKey,
      currentDecimalHour,
      scheduledTherapies,
      machines,
      preferredMachineId: machineId || undefined,
    });
    if (!check.valid && check.availableMachines.length > 0) {
      setMachineId(check.availableMachines[0].id);
    }
  }

  function handleDateChange(nextDateKey: string) {
    if (!isValidIsoDate(nextDateKey)) return;
    setDateKey(nextDateKey);

    const earliest = getEarliestAssignableStartHour({
      targetDateKey: nextDateKey,
      todayDateKey,
      currentDecimalHour,
      startHourMin,
      endHourMax,
      durationHours,
    });

    let nextStart = effectiveStartHour;
    if (
      earliest !== null &&
      isSlotInPast(nextStart, nextDateKey, todayDateKey, currentDecimalHour)
    ) {
      nextStart = earliest;
      setStartHour(earliest);
    }

    syncBestMachine(nextDateKey, nurseId, nextStart, durationHours, therapyId);
  }

  function handleTherapyChange(nextId: string) {
    setSelectedUnassignedId(nextId);
    const chosen = unassignedTherapies.find((t) => t.id === nextId);
    if (!chosen) return;

    const nextDuration = chosen.durationHours;
    const nextMaxStart = Math.max(startHourMin, endHourMax - nextDuration);
    const clampedStart = Math.max(
      startHourMin,
      Math.min(nextMaxStart, effectiveStartHour),
    );
    setStartHour(clampedStart);
    syncBestMachine(dateKey, nurseId, clampedStart, nextDuration, chosen.id);
  }

  function handleNurseChange(nextNurse: string) {
    setNurseId(nextNurse);
    syncBestMachine(
      dateKey,
      nextNurse,
      effectiveStartHour,
      durationHours,
      therapyId,
    );
  }

  function handleStartHourChange(nextStart: number) {
    setStartHour(nextStart);
    syncBestMachine(dateKey, nurseId, nextStart, durationHours, therapyId);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!activeSourceItem || !liveValidation.valid) return;
    onConfirm({
      sourceItem: activeSourceItem,
      dateKey,
      nurseId,
      machineId,
      startHour: effectiveStartHour,
    });
  }

  const isReassign = activeSourceItem.kind === 'scheduled';
  const requestedWindow = formatRequestedWindowHint(
    activeSourceItem.therapy.windowStart,
    activeSourceItem.therapy.windowEnd,
  );
  const parsedDate = parseIsoDate(dateKey);
  const formattedChosenDate = Number.isNaN(parsedDate.getTime())
    ? dateKey
    : formatCalendarDate(parsedDate);

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className={styles.header}>
          <h3 id={titleId} className={styles.title}>
            {isSlotMode
              ? 'Asignar hora en calendario'
              : isReassign
                ? `Reprogramar terapia — ${activeSourceItem.therapy.patientName}`
                : `Asignar terapia — ${activeSourceItem.therapy.patientName}`}
          </h3>
          <p className={styles.subtitle}>
            {activeSourceItem.therapy.location} · Duración {durationHours} h
            {requestedWindow ? ` · Ventana ${requestedWindow}` : ''}
          </p>
        </div>

        <form className={styles.form} onSubmit={handleSubmit}>
          {isSlotMode && (
            <div className={styles.field}>
              <label htmlFor="assign-therapy" className="dam-field-label">
                Solicitud por asignar
              </label>
              <select
                ref={(el) => {
                  if (isSlotMode) firstFocusRef.current = el;
                }}
                id="assign-therapy"
                className={styles.select}
                value={activeSourceItem.therapy.id}
                onChange={(e) => handleTherapyChange(e.target.value)}
              >
                {unassignedTherapies.map((item) => (
                  <option key={item.id} value={item.id}>
                    [{item.priority}] {item.patientName} · {item.location} (
                    {item.durationHours} h)
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className={styles.field}>
            <div className={styles.fieldLabelRow}>
              <label htmlFor="assign-date" className="dam-field-label">
                Fecha
              </label>
              <div className={styles.quickDays}>
                <button
                  type="button"
                  className={`${styles.quickDayBtn} ${
                    dateKey === todayDateKey ? styles.quickDayActive : ''
                  } dam-mono`}
                  onClick={() => handleDateChange(todayDateKey)}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  className={`${styles.quickDayBtn} ${
                    dateKey === tomorrowDateKey ? styles.quickDayActive : ''
                  } dam-mono`}
                  onClick={() => handleDateChange(tomorrowDateKey)}
                >
                  Mañana
                </button>
                <button
                  type="button"
                  className={`${styles.quickDayBtn} ${
                    dateKey === plusTwoDateKey ? styles.quickDayActive : ''
                  } dam-mono`}
                  onClick={() => handleDateChange(plusTwoDateKey)}
                >
                  +2 días
                </button>
              </div>
            </div>
            <input
              ref={(el) => {
                if (!isSlotMode) firstFocusRef.current = el;
              }}
              id="assign-date"
              type="date"
              min={todayDateKey}
              className={`${styles.input} dam-mono`}
              value={dateKey}
              onChange={(e) => handleDateChange(e.target.value)}
              required
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="assign-nurse" className="dam-field-label">
              Enfermero/a
            </label>
            <select
              id="assign-nurse"
              className={styles.select}
              value={nurseId}
              onChange={(e) => handleNurseChange(e.target.value)}
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="assign-slot" className="dam-field-label">
              Bloque horario ({formattedChosenDate})
            </label>
            <select
              id="assign-slot"
              className={styles.select}
              value={effectiveStartHour}
              onChange={(e) => handleStartHourChange(Number(e.target.value))}
            >
              {timeSlots.map((slot) => {
                const end = slot + durationHours;
                const isPast = isSlotInPast(
                  slot,
                  dateKey,
                  todayDateKey,
                  currentDecimalHour,
                );
                const busy = dayScheduledTherapies.some(
                  (t) =>
                    t.id !== therapyId &&
                    t.nurseId === nurseId &&
                    (t.status === 'ASIGNADA' ||
                      t.status === 'EN_CAMINO' ||
                      t.status === 'EN_CURSO') &&
                    rangesOverlap(slot, end, t.startHour, t.endHour),
                );
                return (
                  <option key={slot} value={slot} disabled={isPast}>
                    {formatTherapyTimeRange(slot, end)}
                    {isPast
                      ? ' — [Hora pasada]'
                      : busy
                        ? ' — [Ocupado]'
                        : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="assign-machine" className="dam-field-label">
              Máquina
            </label>
            <select
              id="assign-machine"
              className={styles.select}
              value={machineId}
              onChange={(e) => setMachineId(e.target.value)}
            >
              {machines.map((machine) => {
                const isMaint = machine.status === 'EN_MANTENCION';
                const isBusy = dayScheduledTherapies.some(
                  (t) =>
                    t.id !== therapyId &&
                    t.machineId === machine.id &&
                    (t.status === 'ASIGNADA' ||
                      t.status === 'EN_CAMINO' ||
                      t.status === 'EN_CURSO') &&
                    rangesOverlap(
                      effectiveStartHour,
                      endHour,
                      t.startHour,
                      t.endHour,
                    ),
                );
                return (
                  <option
                    key={machine.id}
                    value={machine.id}
                    disabled={isMaint}
                  >
                    {machine.name} ({machine.code})
                    {isMaint
                      ? ' — EN MANTENCIÓN'
                      : isBusy
                        ? ' — [Ocupada en este bloque]'
                        : ' — DISPONIBLE'}
                  </option>
                );
              })}
            </select>
          </div>

          {earliestOnDate === null ? (
            <div className={styles.conflictBox} role="status" aria-live="polite">
              <p className={styles.conflictText}>
                No quedan bloques disponibles el {formattedChosenDate} para una
                terapia de {durationHours} h.
              </p>
              <button
                type="button"
                className={styles.quickActionBtn}
                onClick={() => handleDateChange(tomorrowDateKey)}
              >
                Pasar a mañana
              </button>
            </div>
          ) : !liveValidation.valid ? (
            <div className={styles.conflictBox} role="status" aria-live="polite">
              <p className={styles.conflictText}>
                {liveValidation.conflictReason ??
                  'El bloque seleccionado no está disponible.'}
              </p>
            </div>
          ) : null}

          <div className={styles.actions}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={styles.btnPrimary}
              disabled={!liveValidation.valid || !nurseId || !machineId}
            >
              {isReassign ? 'Guardar cambios' : 'Confirmar asignación'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
