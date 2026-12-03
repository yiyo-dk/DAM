import { THERAPY_STATUS_LABELS } from '../../../domain/therapyRules';
import { ROLE_LABELS } from '../../../types/navigation';
import type { TherapyEvent } from '../../../types/therapy';
import { formatDateTimeShort } from '../../../utils/date';
import styles from './TherapyTimeline.module.css';

export interface TherapyTimelineProps {
  events: TherapyEvent[];
}

function describeEvent(ev: TherapyEvent): string {
  if (ev.eventType === 'COMMENT') {
    return 'Nota clínica / operativa';
  }
  if (ev.eventType === 'ATTACHMENT') {
    return 'Examen adjunto';
  }
  if (ev.eventType === 'ASSIGNMENT') {
    return ev.fromStatus === 'ASIGNADA'
      ? 'Reasignación de despacho'
      : 'Asignación de despacho';
  }
  if (ev.toStatus && ev.fromStatus) {
    return `${THERAPY_STATUS_LABELS[ev.fromStatus]} → ${THERAPY_STATUS_LABELS[ev.toStatus]}`;
  }
  if (ev.toStatus) {
    return `Estado: ${THERAPY_STATUS_LABELS[ev.toStatus]}`;
  }
  return 'Evento registrado';
}

function getDotModifier(ev: TherapyEvent): string {
  if (ev.toStatus === 'CANCELADA' || ev.toStatus === 'RECHAZADA') {
    return styles.dotDanger;
  }
  if (ev.toStatus === 'CONFIRMADA' || ev.toStatus === 'FINALIZADA' || ev.toStatus === 'EN_CURSO') {
    return styles.dotSuccess;
  }
  if (ev.toStatus === 'ASIGNADA' || ev.toStatus === 'EN_CAMINO') {
    return styles.dotPrimary;
  }
  return '';
}

export function TherapyTimeline({ events }: TherapyTimelineProps) {
  if (events.length === 0) {
    return (
      <p className={styles.emptyText}>
        Aún no hay eventos registrados en la bitácora.
      </p>
    );
  }

  return (
    <ol className={styles.list}>
      {events.map((ev) => (
        <li key={ev.id} className={styles.item}>
          <span
            className={`${styles.dot} ${getDotModifier(ev)}`}
            aria-hidden="true"
          />
          <div className={styles.card}>
            <div className={styles.topRow}>
              <span className={`${styles.eventTitle} dam-mono`}>
                {describeEvent(ev)}
              </span>
              <time
                dateTime={ev.createdAt}
                className={`${styles.timestamp} dam-mono`}
              >
                {formatDateTimeShort(ev.createdAt)}
              </time>
            </div>
            <p className={styles.actorLine}>
              <span className={styles.actorName}>{ev.actorName}</span>
              {ev.actorRole && (
                <span className={`${styles.rolePill} dam-mono`}>
                  {ROLE_LABELS[ev.actorRole]}
                </span>
              )}
            </p>
            {ev.comment && <p className={styles.comment}>{ev.comment}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}
