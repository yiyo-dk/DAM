import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type {
  ActiveDragItem,
  BoardEmployee,
  BoardMachine,
  ScheduledTherapy,
} from '../../../types/board';
import { formatTherapyTimeRange } from '../../../utils/date';
import { rangesOverlap } from '../../../utils/slotValidation';
import styles from './ContextAssignModal.module.css';

export interface ContextAssignModalProps {
  target: ActiveDragItem | null;
  employees: BoardEmployee[];
  machines: BoardMachine[];
  scheduledTherapies: ScheduledTherapy[];
  startHourMin: number;
  endHourMax: number;
  currentDecimalHour: number;
  onConfirm: (selection: {
    nurseId: string;
    machineId: string;
    startHour: number;
  }) => void;
  onClose: () => void;
}

export function ContextAssignModal({
  target,
  employees,
  machines,
  scheduledTherapies,
  startHourMin,
  endHourMax,
  currentDecimalHour,
  onConfirm,
  onClose,
}: ContextAssignModalProps) {
  const titleId = useId();
  const nurseSelectRef = useRef<HTMLSelectElement>(null);

  const durationHours = target
    ? target.kind === 'unassigned'
      ? target.therapy.durationHours
      : target.therapy.endHour - target.therapy.startHour
    : 2;

  const initialNurseId =
    target?.kind === 'scheduled'
      ? target.therapy.nurseId
      : (employees[0]?.id ?? '');

  const earliestValidSlot = Math.min(
    endHourMax - durationHours,
    Math.max(startHourMin, Math.ceil(currentDecimalHour * 2) / 2),
  );

  const initialStartHour =
    target?.kind === 'scheduled' &&
    target.therapy.startHour >= currentDecimalHour
      ? target.therapy.startHour
      : earliestValidSlot;

  const initialMachineId =
    target?.kind === 'scheduled'
      ? target.therapy.machineId
      : (machines.find((m) => m.status === 'DISPONIBLE')?.id ?? '');

  const [nurseId, setNurseId] = useState(initialNurseId);
  const [startHour, setStartHour] = useState(initialStartHour);
  const [machineId, setMachineId] = useState(initialMachineId);

  useEffect(() => {
    if (!target) return;
    setNurseId(initialNurseId);
    setStartHour(initialStartHour);
    setMachineId(initialMachineId);
    window.requestAnimationFrame(() => {
      nurseSelectRef.current?.focus();
    });
  }, [target, initialNurseId, initialStartHour, initialMachineId]);

  useEffect(() => {
    if (!target) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [target, onClose]);

  if (!target) return null;

  const therapyId = target.therapy.id;
  const maxStart = endHourMax - durationHours;
  const timeSlots: number[] = [];
  for (let h = startHourMin; h <= maxStart; h += 0.5) {
    timeSlots.push(h);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onConfirm({ nurseId, machineId, startHour });
  }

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
            Asignar terapia — {target.therapy.patientName}
          </h3>
          <p className={styles.subtitle}>
            {target.therapy.location} · Duración {durationHours} h
          </p>
        </div>

        <form className={styles.form} onSubmit={handleSubmit}>
          <div className={styles.field}>
            <label htmlFor="assign-nurse" className="dam-field-label">
              Enfermero/a
            </label>
            <select
              ref={nurseSelectRef}
              id="assign-nurse"
              className={styles.select}
              value={nurseId}
              onChange={(e) => setNurseId(e.target.value)}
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
              Bloque horario
            </label>
            <select
              id="assign-slot"
              className={styles.select}
              value={startHour}
              onChange={(e) => setStartHour(Number(e.target.value))}
            >
              {timeSlots.map((slot) => {
                const end = slot + durationHours;
                const isPast = slot < currentDecimalHour;
                const busy = scheduledTherapies.some(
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
                const end = startHour + durationHours;
                const isBusy = scheduledTherapies.some(
                  (t) =>
                    t.id !== therapyId &&
                    t.machineId === machine.id &&
                    (t.status === 'ASIGNADA' ||
                      t.status === 'EN_CAMINO' ||
                      t.status === 'EN_CURSO') &&
                    rangesOverlap(startHour, end, t.startHour, t.endHour),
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

          <div className={styles.actions}>
            <button
              type="button"
              className={styles.btnSecondary}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button type="submit" className={styles.btnPrimary}>
              Confirmar asignación
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
