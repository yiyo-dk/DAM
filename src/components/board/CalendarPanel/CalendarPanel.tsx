import { formatCalendarDate, formatIsoDate } from '../../../utils/date';
import styles from './CalendarPanel.module.css';

export function CalendarPanel() {
  const today = new Date();

  return (
    <section
      className={`${styles.panel} dam-panel`}
      aria-labelledby="calendar-panel-title"
    >
      <header className={styles.header}>
        <h2 id="calendar-panel-title" className={styles.title}>
          Calendario
        </h2>
        <time className={styles.date} dateTime={formatIsoDate(today)}>
          {formatCalendarDate(today)}
        </time>
      </header>
      <div className={styles.body} />
    </section>
  );
}
