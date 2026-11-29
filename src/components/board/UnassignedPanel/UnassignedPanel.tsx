import type { UnassignedTherapy } from '../../../types/board';
import styles from './UnassignedPanel.module.css';

export interface UnassignedPanelProps {
  items: UnassignedTherapy[];
}

function formatDuration(hours: number): string {
  return hours === 1 ? '1 hora' : `${hours} horas`;
}

function formatPriorityLabel(priority: UnassignedTherapy['priority']): string {
  if (priority === 'URGENTE') return 'Urgente';
  if (priority === 'ALTA') return 'Alta';
  return 'Pendiente';
}

export function UnassignedPanel({ items }: UnassignedPanelProps) {
  return (
    <aside
      className={`${styles.panel} dam-panel`}
      aria-labelledby="unassigned-panel-title"
    >
      <header className={styles.header}>
        <h2 id="unassigned-panel-title" className={styles.title}>
          Por asignar
        </h2>
        <span
          className={styles.count}
          aria-label={`${items.length} solicitudes por asignar`}
        >
          {items.length}
        </span>
      </header>

      <div className={styles.body}>
        {items.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>Sin solicitudes pendientes</p>
            <p className={styles.emptyHint}>
              Todas las terapias han sido asignadas en el calendario.
            </p>
          </div>
        ) : (
          <ul className={styles.list} aria-label="Solicitudes por asignar">
            {items.map((item) => {
              const isUrgent = item.priority === 'URGENTE';
              return (
                <li key={item.id}>
                  <article
                    className={`${styles.card} ${isUrgent ? styles.cardUrgent : ''}`}
                    tabIndex={0}
                  >
                    <h3 className={styles.patientName}>{item.patientName}</h3>
                    <dl className={styles.meta}>
                      <dt className={styles.metaLabel}>Ubicación</dt>
                      <dd className={styles.metaValue}>{item.location}</dd>
                      <dt className={styles.metaLabel}>Tiempo</dt>
                      <dd className={styles.metaValue}>
                        {formatDuration(item.durationHours)}
                      </dd>
                    </dl>
                    <p className={styles.status}>
                      {formatPriorityLabel(item.priority)}
                    </p>
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
