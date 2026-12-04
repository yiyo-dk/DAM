import { useDraggable, useDroppable } from '@dnd-kit/core';
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
} from 'react';
import type {
  ActiveDragItem,
  BoardEmployee,
  DropPreviewState,
  ScheduledTherapy,
} from '../../../types/board';
import {
  addDaysToKey,
  compareDateKeys,
  formatCalendarDate,
  formatFullDateLabel,
  formatHourMark,
  formatIsoDate,
  formatRelativeDayLabel,
  formatTherapyTimeRange,
  formatTimeBadge,
  getShortWeekdayLabel,
  getWeekDateKeys,
  isValidIsoDate,
  parseIsoDate,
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
  selectedDateKey: string;
  onSelectDateKey: (dateKey: string) => void;
  unassignedCount?: number;
  now?: Date;
  activeWindowRange?: { startHour: number; endHour: number } | null;
  dropPreview?: DropPreviewState | null;
  rejectedTherapyId?: string | null;
  rowsAreaRef?: RefObject<HTMLDivElement | null>;
  onKeyboardReassign?: (item: ActiveDragItem) => void;
  onSlotClick?: (slot: { nurseId: string; startHour: number }) => void;
  onOpenAssignClick?: () => void;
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

  function handleClick() {
    if (!canDrag) return;
    onKeyboardReassign?.(dragData);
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
        onClick={canDrag ? handleClick : undefined}
        onKeyDown={canDrag ? handleKeyDown : undefined}
        aria-label={
          canDrag
            ? `${therapy.patientName}, ${therapy.location}, ${formatTherapyTimeRange(
                therapy.startHour,
                therapy.endHour,
              )}, ${therapy.machineName}. Arrastra para mover o haz clic para reprogramar fecha y hora.`
            : undefined
        }
      />
    </div>
  );
}

interface DroppableEmployeeRowProps {
  employee: BoardEmployee;
  therapies: ScheduledTherapy[];
  preview: DropPreviewState | null;
  rejectedTherapyId?: string | null;
  canClickSlots: boolean;
  dayComparison: -1 | 0 | 1;
  decimalHour: number;
  onKeyboardReassign?: (item: ActiveDragItem) => void;
  onSlotClick?: (slot: { nurseId: string; startHour: number }) => void;
}

function DroppableEmployeeRow({
  employee,
  therapies,
  preview,
  rejectedTherapyId,
  canClickSlots,
  dayComparison,
  decimalHour,
  onKeyboardReassign,
  onSlotClick,
}: DroppableEmployeeRowProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: `nurse-row:${employee.id}`,
    data: { nurseId: employee.id },
  });

  const previewLeft = preview ? hourToTimelinePx(preview.startHour) : 0;
  const previewWidth = preview
    ? (preview.endHour - preview.startHour) * CALENDAR_HOUR_COL_WIDTH
    : 0;

  function handleRowClick(event: MouseEvent<HTMLDivElement>) {
    if (!canClickSlots || !onSlotClick) return;
    if (event.target !== event.currentTarget) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const relativeX = event.clientX - rect.left;
    const rawHour =
      CALENDAR_START_HOUR +
      (relativeX - CALENDAR_TIMELINE_PAD_X) / CALENDAR_HOUR_COL_WIDTH;
    const snapped = Math.floor(rawHour * 2) / 2;
    const clamped = Math.max(
      CALENDAR_START_HOUR,
      Math.min(CALENDAR_END_HOUR - 1, snapped),
    );

    if (dayComparison === 0 && clamped < decimalHour) {
      return;
    }

    onSlotClick({ nurseId: employee.id, startHour: clamped });
  }

  return (
    <div
      ref={setNodeRef}
      className={`${styles.timelineRow} ${isOver ? styles.timelineRowActive : ''} ${
        canClickSlots ? styles.timelineRowSchedulable : ''
      }`}
      onClick={handleRowClick}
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
  selectedDateKey,
  onSelectDateKey,
  unassignedCount = 0,
  now,
  activeWindowRange = null,
  dropPreview = null,
  rejectedTherapyId,
  rowsAreaRef,
  onKeyboardReassign,
  onSlotClick,
  onOpenAssignClick,
}: CalendarPanelProps) {
  const sliderId = useId();
  const dateInputId = useId();
  const scrollerRef = useRef<HTMLDivElement>(null);

  const [fallbackNow, setFallbackNow] = useState<Date>(() => new Date());
  const [scrollLeft, setScrollLeft] = useState(0);
  const [maxScroll, setMaxScroll] = useState(0);

  useEffect(() => {
    if (now) return;
    const timer = window.setInterval(() => {
      setFallbackNow(new Date());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [now]);

  const effectiveNow = now ?? fallbackNow;
  const todayDateKey = formatIsoDate(effectiveNow);
  const selectedDate = useMemo(() => {
    const parsed = parseIsoDate(selectedDateKey);
    return Number.isNaN(parsed.getTime()) ? effectiveNow : parsed;
  }, [selectedDateKey, effectiveNow]);

  const dayComparison = compareDateKeys(selectedDateKey, todayDateKey);
  const isToday = dayComparison === 0;
  const isPastDay = dayComparison < 0;
  const relativeDayLabel = formatRelativeDayLabel(selectedDateKey, todayDateKey);

  const countsByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const therapy of scheduledTherapies) {
      map.set(therapy.dateKey, (map.get(therapy.dateKey) ?? 0) + 1);
    }
    return map;
  }, [scheduledTherapies]);

  const dayTherapies = useMemo(
    () =>
      scheduledTherapies.filter((item) => item.dateKey === selectedDateKey),
    [scheduledTherapies, selectedDateKey],
  );

  const weekDateKeys = useMemo(
    () => getWeekDateKeys(selectedDateKey),
    [selectedDateKey],
  );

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

  function handleDateInputChange(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;
    if (isValidIsoDate(value)) {
      onSelectDateKey(value);
    }
  }

  const decimalHour = effectiveNow.getHours() + effectiveNow.getMinutes() / 60;
  const isWithinShift =
    isToday &&
    decimalHour >= CALENDAR_START_HOUR &&
    decimalHour <= CALENDAR_END_HOUR;
  const currentTimeOffset = isWithinShift
    ? hourToTimelinePx(decimalHour)
    : null;

  const pastWidthPx = isPastDay
    ? CANVAS_WIDTH
    : !isToday
      ? 0
      : decimalHour <= CALENDAR_START_HOUR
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

  const canClickSlots = !isPastDay && unassignedCount > 0 && Boolean(onSlotClick);
  const dayCountLabel =
    dayTherapies.length === 1
      ? '1 terapia'
      : `${dayTherapies.length} terapias`;

  return (
    <section
      className={`${styles.panel} dam-panel`}
      aria-labelledby="calendar-panel-title"
    >
      <header className={styles.header}>
        <div className={styles.headerMeta}>
          <h2 id="calendar-panel-title" className={styles.title}>
            Calendario
          </h2>
          <time className={styles.date} dateTime={selectedDateKey}>
            {formatCalendarDate(selectedDate, effectiveNow)}
          </time>
          {relativeDayLabel ? (
            <span
              className={`${styles.dayChip} ${
                isToday ? styles.dayChipToday : ''
              } dam-mono`}
            >
              {relativeDayLabel}
            </span>
          ) : isPastDay ? (
            <span className={`${styles.dayChip} ${styles.dayChipPast} dam-mono`}>
              Pasado
            </span>
          ) : null}
          <span className={`${styles.countChip} dam-mono`}>{dayCountLabel}</span>
        </div>

        <div className={styles.headerControls}>
          <div
            className={styles.dateNav}
            role="group"
            aria-label="Navegación por fecha"
          >
            <button
              type="button"
              className={styles.navTodayBtn}
              disabled={isToday}
              onClick={() => onSelectDateKey(todayDateKey)}
              aria-label="Ir al día de hoy"
            >
              Hoy
            </button>
            <button
              type="button"
              className={styles.navStepBtn}
              onClick={() => onSelectDateKey(addDaysToKey(selectedDateKey, -1))}
              aria-label="Día anterior"
              title="Día anterior"
            >
              ‹
            </button>
            <label htmlFor={dateInputId} className="sr-only">
              Seleccionar fecha del calendario
            </label>
            <input
              id={dateInputId}
              type="date"
              className={`${styles.dateInput} dam-mono`}
              value={selectedDateKey}
              onChange={handleDateInputChange}
            />
            <button
              type="button"
              className={styles.navStepBtn}
              onClick={() => onSelectDateKey(addDaysToKey(selectedDateKey, 1))}
              aria-label="Día siguiente"
              title="Día siguiente"
            >
              ›
            </button>
          </div>

          {onOpenAssignClick && (
            <button
              type="button"
              className={styles.assignBtn}
              disabled={unassignedCount === 0}
              onClick={onOpenAssignClick}
              title={
                unassignedCount === 0
                  ? 'No hay solicitudes pendientes por asignar'
                  : 'Asignar una solicitud pendiente a una fecha y bloque horario'
              }
            >
              + Asignar hora
            </button>
          )}
        </div>
      </header>

      <nav className={styles.weekStrip} aria-label="Días de la semana">
        {weekDateKeys.map((dateKey) => {
          const dayDate = parseIsoDate(dateKey);
          const count = countsByDate.get(dateKey) ?? 0;
          const selected = dateKey === selectedDateKey;
          const dayIsToday = dateKey === todayDateKey;
          const dayIsPast = dateKey < todayDateKey;
          const ariaSummary = `${formatFullDateLabel(dayDate)}, ${
            count === 1 ? '1 terapia programada' : `${count} terapias programadas`
          }`;

          return (
            <button
              key={dateKey}
              type="button"
              className={`${styles.weekDayBtn} ${
                selected ? styles.weekDaySelected : ''
              } ${dayIsToday ? styles.weekDayToday : ''} ${
                dayIsPast && !selected ? styles.weekDayPast : ''
              }`}
              aria-pressed={selected}
              aria-current={dayIsToday ? 'date' : undefined}
              aria-label={ariaSummary}
              onClick={() => onSelectDateKey(dateKey)}
            >
              <span className={styles.weekDayName}>
                {getShortWeekdayLabel(dayDate)}
              </span>
              <span className={`${styles.weekDayNum} dam-mono`}>
                {dayDate.getDate()}
              </span>
              {count > 0 && (
                <span
                  className={`${styles.weekDayCount} dam-mono`}
                  aria-hidden="true"
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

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
            {isPastDay ? (
              <span className={`${styles.sliderHint} dam-mono`}>
                Solo consulta · día pasado
              </span>
            ) : canClickSlots ? (
              <span className={`${styles.sliderHint} dam-mono`}>
                Arrastra o haz clic en un bloque libre para asignar
              </span>
            ) : null}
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
              aria-label={`Grilla horaria de empleados para ${formatFullDateLabel(selectedDate)}`}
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

                    {activeWindowRange && (
                      <div
                        className={styles.requestedWindowZone}
                        style={{
                          left: `${hourToTimelinePx(activeWindowRange.startHour)}px`,
                          width: `${
                            (activeWindowRange.endHour -
                              activeWindowRange.startHour) *
                            CALENDAR_HOUR_COL_WIDTH
                          }px`,
                        }}
                      >
                        <span
                          className={`${styles.requestedWindowLabel} dam-mono`}
                        >
                          Ventana médica
                        </span>
                      </div>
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
                    const rowTherapies = dayTherapies.filter(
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
                        canClickSlots={canClickSlots}
                        dayComparison={dayComparison}
                        decimalHour={decimalHour}
                        onKeyboardReassign={onKeyboardReassign}
                        onSlotClick={onSlotClick}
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
