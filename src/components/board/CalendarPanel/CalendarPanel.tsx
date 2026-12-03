import { useDraggable, useDroppable } from '@dnd-kit/core';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import type {
  ActiveDragItem,
  BoardEmployee,
  DropPreviewState,
  ScheduledTherapy,
} from '../../../types/board';
import {
  formatCalendarDate,
  formatHourMark,
  formatIsoDate,
  formatTherapyTimeRange,
  formatTimeBadge,
} from '../../../utils/date';
import { ScheduledTherapyCard } from '../../ui/TherapyCard';
import styles from './CalendarPanel.module.css';

export const CALENDAR_START_HOUR = 7; // 7:00 am
export const CALENDAR_END_HOUR = 22; // 10:00 pm
export const CALENDAR_HOUR_COL_WIDTH = 152;
export const CALENDAR_TIMELINE_PAD_X = 56;

const HOURS = Array.from(
  { length: CALENDAR_END_HOUR - CALENDAR_START_HOUR + 1 },
  (_, index) => CALENDAR_START_HOUR + index,
);
const CANVAS_WIDTH =
  CALENDAR_TIMELINE_PAD_X * 2 + (HOURS.length - 1) * CALENDAR_HOUR_COL_WIDTH;

export function hourToTimelinePx(decimalHour: number): number {
  return (
    CALENDAR_TIMELINE_PAD_X +
    (decimalHour - CALENDAR_START_HOUR) * CALENDAR_HOUR_COL_WIDTH
  );
}

export interface CalendarPanelProps {
  employees: BoardEmployee[];
  scheduledTherapies: ScheduledTherapy[];
  dropPreview?: DropPreviewState | null;
  rejectedTherapyId?: string | null;
  rowsAreaRef?: RefObject<HTMLDivElement | null>;
  onKeyboardReassign?: (item: ActiveDragItem) => void;
}

interface PositionedTherapyItemProps {
  therapy: ScheduledTherapy;
  isRejected: boolean;
  onKeyboardReassign?: (item: ActiveDragItem) => void;
}

function PositionedTherapyItem({
  therapy,
  isRejected,
  onKeyboardReassign,
}: PositionedTherapyItemProps) {
  const canDrag = therapy.status === 'ASIGNADA';
  const dragData: ActiveDragItem = { kind: 'scheduled', therapy };
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `scheduled:${therapy.id}`,
    data: dragData,
    disabled: !canDrag,
  });

  const leftPx = hourToTimelinePx(therapy.startHour);
  const widthPx =
    (therapy.endHour - therapy.startHour) * CALENDAR_HOUR_COL_WIDTH;

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!canDrag) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onKeyboardReassign?.(dragData);
    }
  }

  return (
    <div
      ref={setNodeRef}
      className={styles.cardSlot}
      style={{
        left: `${leftPx}px`,
        width: `${widthPx}px`,
      }}
    >
      <ScheduledTherapyCard
        therapy={therapy}
        isInteractive={canDrag}
        isDragging={isDragging}
        isRejected={isRejected}
        {...(canDrag ? listeners : {})}
        {...(canDrag ? attributes : {})}
        tabIndex={canDrag ? 0 : undefined}
        onKeyDown={canDrag ? handleKeyDown : undefined}
      />
    </div>
  );
}

interface DroppableEmployeeRowProps {
  employee: BoardEmployee;
  therapies: ScheduledTherapy[];
  preview: DropPreviewState | null;
  rejectedTherapyId?: string | null;
  onKeyboardReassign?: (item: ActiveDragItem) => void;
}

function DroppableEmployeeRow({
  employee,
  therapies,
  preview,
  rejectedTherapyId,
  onKeyboardReassign,
}: DroppableEmployeeRowProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `nurse-row:${employee.id}`,
    data: { nurseId: employee.id },
  });

  const previewLeft = preview ? hourToTimelinePx(preview.startHour) : 0;
  const previewWidth = preview
    ? (preview.endHour - preview.startHour) * CALENDAR_HOUR_COL_WIDTH
    : 0;

  return (
    <div
      ref={setNodeRef}
      className={`${styles.timelineRow} ${isOver ? styles.timelineRowActive : ''}`}
    >
      {therapies.map((therapy) => (
        <PositionedTherapyItem
          key={therapy.id}
          therapy={therapy}
          isRejected={rejectedTherapyId === therapy.id}
          onKeyboardReassign={onKeyboardReassign}
        />
      ))}

      {preview && (
        <div
          className={`${styles.dropPreview} ${
            preview.valid ? styles.dropPreviewValid : styles.dropPreviewConflict
          }`}
          style={{
            left: `${previewLeft}px`,
            width: `${previewWidth}px`,
          }}
          aria-hidden="true"
        >
          <span className={`${styles.previewTime} dam-mono`}>
            {formatTherapyTimeRange(preview.startHour, preview.endHour)}
          </span>
          <span className={`${styles.previewHint} dam-mono`}>
            {preview.valid
              ? `Disponible · ${preview.machine?.name ?? ''}`
              : (preview.conflictReason ?? 'Bloque no disponible')}
          </span>
        </div>
      )}
    </div>
  );
}

export function CalendarPanel({
  employees,
  scheduledTherapies,
  dropPreview = null,
  rejectedTherapyId,
  rowsAreaRef,
  onKeyboardReassign,
}: CalendarPanelProps) {
  const sliderId = useId();
  const scrollerRef = useRef<HTMLDivElement>(null);

  const [effectiveNow, setEffectiveNow] = useState<Date>(() => new Date());
  const [scrollLeft, setScrollLeft] = useState(0);
  const [maxScroll, setMaxScroll] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setEffectiveNow(new Date());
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

  const decimalHour = effectiveNow.getHours() + effectiveNow.getMinutes() / 60;
  const isWithinShift =
    decimalHour >= CALENDAR_START_HOUR && decimalHour <= CALENDAR_END_HOUR;
  const currentTimeOffset = isWithinShift ? hourToTimelinePx(decimalHour) : null;

  const pastWidthPx =
    decimalHour <= CALENDAR_START_HOUR
      ? 0
      : decimalHour >= CALENDAR_END_HOUR
        ? CANVAS_WIDTH
        : hourToTimelinePx(decimalHour);

  const visibleStartHour = Math.min(
    CALENDAR_END_HOUR,
    Math.floor(
      CALENDAR_START_HOUR + Math.max(0, scrollLeft) / CALENDAR_HOUR_COL_WIDTH,
    ),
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
        <time className={styles.date} dateTime={formatIsoDate(effectiveNow)}>
          {formatCalendarDate(effectiveNow)}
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
              {formatHourMark(CALENDAR_START_HOUR)}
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
              {formatHourMark(CALENDAR_END_HOUR)}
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
                  {HOURS.map((hour) => (
                    <span
                      key={hour}
                      className={`${styles.hourLabel} dam-mono`}
                      style={{
                        left: `${hourToTimelinePx(hour)}px`,
                      }}
                    >
                      {formatHourMark(hour)}
                    </span>
                  ))}

                  {currentTimeOffset !== null && (
                    <span
                      className={`${styles.currentTimeBadge} dam-mono`}
                      style={{ left: `${currentTimeOffset}px` }}
                      aria-label={`Hora actual ${formatTimeBadge(effectiveNow)}`}
                    >
                      {formatTimeBadge(effectiveNow)}
                    </span>
                  )}
                </div>

                <div ref={rowsAreaRef} className={styles.rowsArea}>
                  <div className={styles.verticalLinesLayer} aria-hidden="true">
                    {pastWidthPx > 0 && (
                      <div
                        className={styles.pastZone}
                        style={{ width: `${pastWidthPx}px` }}
                      />
                    )}

                    {HOURS.map((hour) => (
                      <div
                        key={hour}
                        className={styles.hourGridLine}
                        style={{
                          left: `${hourToTimelinePx(hour)}px`,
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

                  {employees.map((employee) => {
                    const rowTherapies = scheduledTherapies.filter(
                      (item) => item.nurseId === employee.id,
                    );
                    const rowPreview =
                      dropPreview?.nurseId === employee.id ? dropPreview : null;

                    return (
                      <DroppableEmployeeRow
                        key={employee.id}
                        employee={employee}
                        therapies={rowTherapies}
                        preview={rowPreview}
                        rejectedTherapyId={rejectedTherapyId}
                        onKeyboardReassign={onKeyboardReassign}
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
