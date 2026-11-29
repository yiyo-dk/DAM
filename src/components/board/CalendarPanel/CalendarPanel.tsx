import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import type { BoardEmployee } from '../../../types/board';
import {
  formatCalendarDate,
  formatHourMark,
  formatIsoDate,
  formatTimeBadge,
} from '../../../utils/date';
import styles from './CalendarPanel.module.css';

export interface CalendarPanelProps {
  employees: BoardEmployee[];
}

const START_HOUR = 7; // 7:00 am
const END_HOUR = 22; // 10:00 pm
const HOURS = Array.from(
  { length: END_HOUR - START_HOUR + 1 },
  (_, index) => START_HOUR + index,
);
const HOUR_COL_WIDTH = 152;
const TIMELINE_PAD_X = 56;
const CANVAS_WIDTH =
  TIMELINE_PAD_X * 2 + (HOURS.length - 1) * HOUR_COL_WIDTH;

export function CalendarPanel({ employees }: CalendarPanelProps) {
  const sliderId = useId();
  const scrollerRef = useRef<HTMLDivElement>(null);

  const [now, setNow] = useState<Date>(() => new Date());
  const [scrollLeft, setScrollLeft] = useState(0);
  const [maxScroll, setMaxScroll] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) {
      setMaxScroll(0);
      setScrollLeft(0);
      return;
    }

    function syncDimensions() {
      const el = scrollerRef.current;
      if (!el) return;
      const nextMax = Math.max(0, el.scrollWidth - el.clientWidth);
      setMaxScroll(nextMax);
      setScrollLeft(Math.min(Math.round(el.scrollLeft), nextMax));
    }

    syncDimensions();

    const observer = new ResizeObserver(syncDimensions);
    observer.observe(scroller);
    window.addEventListener('resize', syncDimensions);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncDimensions);
    };
  }, [employees.length]);

  function handleTimelineScroll() {
    const el = scrollerRef.current;
    if (!el) return;
    setScrollLeft(Math.round(el.scrollLeft));
  }

  function handleSliderChange(event: ChangeEvent<HTMLInputElement>) {
    const nextValue = Number(event.target.value);
    setScrollLeft(nextValue);
    if (scrollerRef.current) {
      scrollerRef.current.scrollLeft = nextValue;
    }
  }

  const decimalHour = now.getHours() + now.getMinutes() / 60;
  const isWithinShift = decimalHour >= START_HOUR && decimalHour <= END_HOUR;
  const currentTimeOffset = isWithinShift
    ? TIMELINE_PAD_X + (decimalHour - START_HOUR) * HOUR_COL_WIDTH
    : null;

  const visibleStartHour = Math.min(
    END_HOUR,
    Math.floor(START_HOUR + Math.max(0, scrollLeft) / HOUR_COL_WIDTH),
  );

  return (
    <section
      className={`${styles.panel} dam-panel`}
      aria-labelledby="calendar-panel-title"
    >
      <header className={styles.header}>
        <h2 id="calendar-panel-title" className={styles.title}>
          Calendario
        </h2>
        <time className={styles.date} dateTime={formatIsoDate(now)}>
          {formatCalendarDate(now)}
        </time>
      </header>

      {employees.length === 0 ? (
        <div className={styles.emptyWrapper}>
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>Sin empleados registrados</p>
            <p className={styles.emptyHint}>
              Agrega enfermeros activos para visualizar sus carriles horarios en
              el calendario.
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className={styles.sliderBar}>
            <label htmlFor={sliderId} className="dam-field-label">
              Línea de tiempo
            </label>
            <span className={`${styles.sliderRangeLabel} dam-mono`}>
              {formatHourMark(START_HOUR)}
            </span>
            <input
              id={sliderId}
              type="range"
              className={styles.sliderInput}
              min={0}
              max={maxScroll || 1}
              step={1}
              value={Math.min(scrollLeft, maxScroll)}
              disabled={maxScroll <= 0}
              onChange={handleSliderChange}
              aria-label="Deslizador horizontal de línea de tiempo"
              aria-valuetext={`Vista desde ${formatHourMark(visibleStartHour)}`}
            />
            <span className={`${styles.sliderRangeLabel} dam-mono`}>
              {formatHourMark(END_HOUR)}
            </span>
          </div>

          <div className={styles.gridContainer}>
            <div
              className={styles.employeeColumn}
              aria-label="Empleados activos"
            >
              <div className={styles.cornerCell} aria-hidden="true" />
              {employees.map((employee) => (
                <div key={employee.id} className={styles.employeeCell}>
                  <span className={styles.employeeName}>
                    {employee.fullName}
                  </span>
                </div>
              ))}
            </div>

            <div
              ref={scrollerRef}
              className={styles.timelineScroller}
              onScroll={handleTimelineScroll}
              tabIndex={0}
              role="region"
              aria-label="Grilla horaria de empleados"
            >
              <div
                className={styles.timelineCanvas}
                style={{ width: `${CANVAS_WIDTH}px` }}
              >
                <div className={styles.timeAxisRow}>
                  {HOURS.map((hour, index) => (
                    <span
                      key={hour}
                      className={`${styles.hourLabel} dam-mono`}
                      style={{
                        left: `${TIMELINE_PAD_X + index * HOUR_COL_WIDTH}px`,
                      }}
                    >
                      {formatHourMark(hour)}
                    </span>
                  ))}

                  {currentTimeOffset !== null && (
                    <span
                      className={`${styles.currentTimeBadge} dam-mono`}
                      style={{ left: `${currentTimeOffset}px` }}
                      aria-label={`Hora actual ${formatTimeBadge(now)}`}
                    >
                      {formatTimeBadge(now)}
                    </span>
                  )}
                </div>

                <div className={styles.rowsArea}>
                  <div className={styles.verticalLinesLayer} aria-hidden="true">
                    {HOURS.map((hour, index) => (
                      <div
                        key={hour}
                        className={styles.hourGridLine}
                        style={{
                          left: `${TIMELINE_PAD_X + index * HOUR_COL_WIDTH}px`,
                        }}
                      />
                    ))}

                    {currentTimeOffset !== null && (
                      <div
                        className={styles.currentTimeLine}
                        style={{ left: `${currentTimeOffset}px` }}
                      />
                    )}
                  </div>

                  {employees.map((employee) => (
                    <div key={employee.id} className={styles.timelineRow} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
