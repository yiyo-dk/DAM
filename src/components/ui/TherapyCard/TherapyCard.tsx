import type { HTMLAttributes } from 'react';
import type {
  ScheduledTherapy,
  TherapyPriority,
  UnassignedTherapy,
} from '../../../types/board';
import {
  formatRequestedWindowHint,
  formatTherapyTimeRange,
} from '../../../utils/date';
import styles from './TherapyCard.module.css';

function formatDuration(hours: number): string {
  return hours === 1 ? '1 hora' : `${hours} horas`;
}

function formatPriorityLabel(priority: TherapyPriority): string {
  if (priority === 'URGENTE') return 'Urgente';
  if (priority === 'ALTA') return 'Alta';
  return 'Pendiente';
}

function formatScheduledStatusLabel(
  status: ScheduledTherapy['status'],
): string {
  switch (status) {
    case 'ASIGNADA':
      return 'Asignada';
    case 'EN_CAMINO':
      return 'En camino';
    case 'EN_CURSO':
      return 'En curso';
    case 'FINALIZADA':
    case 'CONFIRMADA':
      return 'Completado';
    case 'CANCELADA':
      return 'Cancelado';
    case 'RECHAZADA':
      return 'Rechazada';
  }
}

export interface UnassignedCardProps extends HTMLAttributes<HTMLElement> {
  therapy: UnassignedTherapy;
  timeOverrideLabel?: string;
  isDragging?: boolean;
  isOverlay?: boolean;
  isRejected?: boolean;
}

export function UnassignedTherapyCard({
  therapy,
  timeOverrideLabel,
  isDragging = false,
  isOverlay = false,
  isRejected = false,
  className = '',
  ...rest
}: UnassignedCardProps) {
  const priorityClass =
    therapy.priority === 'URGENTE'
      ? styles.priorityUrgent
      : therapy.priority === 'ALTA'
        ? styles.priorityHigh
        : '';

  const stateClasses = [
    styles.unassignedCard,
    priorityClass,
    isDragging ? styles.draggingSource : '',
    isOverlay ? styles.dragOverlay : '',
    isRejected ? styles.rejectedShake : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const requestedWindowLabel = formatRequestedWindowHint(
    therapy.windowStart,
    therapy.windowEnd,
  );

  return (
    <article className={stateClasses} {...rest}>
      <h3 className={styles.patientName}>{therapy.patientName}</h3>
      <dl className={styles.meta}>
        <dt className={styles.metaLabel}>Ubicación</dt>
        <dd className={styles.metaValue}>{therapy.location}</dd>
        <dt className={styles.metaLabel}>Tiempo</dt>
        <dd className={styles.metaValue}>
          {timeOverrideLabel ?? formatDuration(therapy.durationHours)}
        </dd>
        {requestedWindowLabel && !timeOverrideLabel && (
          <>
            <dt className={`${styles.metaLabel} ${styles.windowMeta}`}>
              Ventana
            </dt>
            <dd className={`${styles.metaValue} ${styles.windowMeta}`}>
              {requestedWindowLabel}
            </dd>
          </>
        )}
      </dl>
      <p className={styles.footerStatus}>
        {formatPriorityLabel(therapy.priority)}
      </p>
    </article>
  );
}

export interface ScheduledCardProps extends HTMLAttributes<HTMLElement> {
  therapy: ScheduledTherapy;
  isInteractive?: boolean;
  isDragging?: boolean;
  isOverlay?: boolean;
  isRejected?: boolean;
}

export function ScheduledTherapyCard({
  therapy,
  isInteractive = false,
  isDragging = false,
  isOverlay = false,
  isRejected = false,
  className = '',
  ...rest
}: ScheduledCardProps) {
  const stateClasses = [
    styles.scheduledCard,
    styles[`status_${therapy.status}`],
    isInteractive ? styles.scheduledInteractive : styles.scheduledStatic,
    isDragging ? styles.draggingSource : '',
    isOverlay ? styles.dragOverlay : '',
    isRejected ? styles.rejectedShake : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article className={stateClasses} {...rest}>
      <div className={styles.scheduledBody}>
        <h3 className={styles.patientName}>{therapy.patientName}</h3>
        <dl className={styles.meta}>
          <dt className={styles.metaLabel}>Ubicación</dt>
          <dd className={styles.metaValue}>{therapy.location}</dd>
          <dt className={styles.metaLabel}>Tiempo</dt>
          <dd className={styles.metaValue}>
            {formatTherapyTimeRange(therapy.startHour, therapy.endHour)}
          </dd>
          <dt className={styles.metaLabel}>Máquina</dt>
          <dd className={styles.metaValue}>{therapy.machineName}</dd>
        </dl>
        <p className={styles.footerStatus}>
          {formatScheduledStatusLabel(therapy.status)}
        </p>
      </div>
    </article>
  );
}
