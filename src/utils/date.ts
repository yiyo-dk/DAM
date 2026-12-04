const SHORT_WEEKDAYS_ES = [
  'Dom',
  'Lun',
  'Mar',
  'Mié',
  'Jue',
  'Vie',
  'Sáb',
] as const;

const FULL_WEEKDAYS_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
] as const;

const SHORT_MONTHS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatCalendarDate(date: Date, referenceDate?: Date): string {
  const weekday = SHORT_WEEKDAYS_ES[date.getDay()];
  const day = date.getDate();
  const month = SHORT_MONTHS_ES[date.getMonth()];
  if (referenceDate && date.getFullYear() !== referenceDate.getFullYear()) {
    return `${weekday} ${day} ${month} ${date.getFullYear()}`;
  }
  return `${weekday} ${day} ${month}`;
}

export function formatFullDateLabel(date: Date): string {
  const weekday = FULL_WEEKDAYS_ES[date.getDay()];
  const day = date.getDate();
  const month = SHORT_MONTHS_ES[date.getMonth()];
  return `${weekday} ${day} ${month} ${date.getFullYear()}`;
}

export function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parsea `YYYY-MM-DD` a un `Date` en hora local (00:00:00), evitando desfases UTC.
 */
export function parseIsoDate(isoDate: string): Date {
  const match = ISO_DATE_PATTERN.exec(isoDate.trim());
  if (!match) {
    return new Date(Number.NaN);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day, 0, 0, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return new Date(Number.NaN);
  }
  return parsed;
}

export function isValidIsoDate(isoDate: string): boolean {
  return !Number.isNaN(parseIsoDate(isoDate).getTime());
}

export function addDays(date: Date, deltaDays: number): Date {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + deltaDays,
    0,
    0,
    0,
    0,
  );
}

export function addDaysToKey(dateKey: string, deltaDays: number): string {
  const parsed = parseIsoDate(dateKey);
  if (Number.isNaN(parsed.getTime())) {
    return dateKey;
  }
  return formatIsoDate(addDays(parsed, deltaDays));
}

export function compareDateKeys(keyA: string, keyB: string): -1 | 0 | 1 {
  if (keyA < keyB) return -1;
  if (keyA > keyB) return 1;
  return 0;
}

/**
 * Retorna los 7 días (Lun–Dom) de la semana calendario correspondiente a `dateKey`.
 */
export function getWeekDateKeys(dateKey: string): string[] {
  const parsed = parseIsoDate(dateKey);
  if (Number.isNaN(parsed.getTime())) {
    return [];
  }
  const dayOfWeek = parsed.getDay(); // 0=Dom, 1=Lun, ..., 6=Sáb
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = addDays(parsed, diffToMonday);
  return Array.from({ length: 7 }, (_, index) =>
    formatIsoDate(addDays(monday, index)),
  );
}

export function getShortWeekdayLabel(date: Date): string {
  return SHORT_WEEKDAYS_ES[date.getDay()];
}

export function formatRelativeDayLabel(
  dateKey: string,
  todayKey: string,
): string | null {
  if (dateKey === todayKey) return 'Hoy';
  if (dateKey === addDaysToKey(todayKey, 1)) return 'Mañana';
  if (dateKey === addDaysToKey(todayKey, -1)) return 'Ayer';
  return null;
}

/**
 * Convierte un rango ISO (`scheduled_start`, `scheduled_end`) a su día local
 * (`YYYY-MM-DD`) y horas decimales, preservando cruces de medianoche.
 */
export function scheduledRangeToLocalDayHours(
  startIso: string,
  endIso: string,
): {
  dateKey: string;
  startHour: number;
  endHour: number;
} {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const dateKey = formatIsoDate(start);
  const startHour = start.getHours() + start.getMinutes() / 60;
  const sameDay = formatIsoDate(end) === dateKey;
  const endHour = sameDay
    ? end.getHours() + end.getMinutes() / 60
    : startHour +
      Math.max(0.5, (end.getTime() - start.getTime()) / 3_600_000);
  return {
    dateKey,
    startHour: Number(startHour.toFixed(4)),
    endHour: Number(endHour.toFixed(4)),
  };
}

/**
 * Formatea brevemente una ventana médica solicitada para mostrar en tarjetas o modales.
 * Ej.: `4 Dic · 09:00–13:00` o `3–4 Dic · 22:00–02:00`.
 */
export function formatRequestedWindowHint(
  startIso?: string,
  endIso?: string,
): string | null {
  if (!startIso || !endIso) return null;
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return null;
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  const startTime = `${pad(start.getHours())}:${pad(start.getMinutes())}`;
  const endTime = `${pad(end.getHours())}:${pad(end.getMinutes())}`;
  const startDateLabel = `${start.getDate()} ${SHORT_MONTHS_ES[start.getMonth()]}`;
  if (formatIsoDate(start) === formatIsoDate(end)) {
    return `${startDateLabel} · ${startTime}–${endTime}`;
  }
  const endDateLabel = `${end.getDate()} ${SHORT_MONTHS_ES[end.getMonth()]}`;
  return `${startDateLabel} ${startTime} – ${endDateLabel} ${endTime}`;
}

export function formatHourMark(hour24: number): string {
  const normalized = ((hour24 % 24) + 24) % 24;
  const period = normalized < 12 ? 'am' : 'pm';
  const hour12 = normalized % 12 || 12;
  return `${hour12}:00 ${period}`;
}

export function formatTimeBadge(date: Date): string {
  const hours24 = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const period = hours24 < 12 ? 'am' : 'pm';
  const hour12 = hours24 % 12 || 12;
  return `${hour12}:${minutes} ${period}`;
}

function splitDecimalHour(decimalHour: number): {
  hour12: number;
  minutes: string;
  period: 'am' | 'pm';
} {
  const totalMinutes = Math.round(decimalHour * 60);
  const hours24 = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  const period: 'am' | 'pm' = hours24 < 12 ? 'am' : 'pm';
  const hour12 = hours24 % 12 || 12;
  return {
    hour12,
    minutes: String(mins).padStart(2, '0'),
    period,
  };
}

export function formatDecimalHour(decimalHour: number): string {
  const { hour12, minutes, period } = splitDecimalHour(decimalHour);
  return `${hour12}:${minutes} ${period}`;
}

/**
 * Formato exacto de las tarjetas del calendario en el mockup:
 * ej. `10:30–12:30 pm · 2 h`, `7:30–9:30 am · 2 h`
 */
export function formatTherapyTimeRange(
  startHour: number,
  endHour: number,
): string {
  const start = splitDecimalHour(startHour);
  const end = splitDecimalHour(endHour);
  const duration = Number((endHour - startHour).toFixed(1));
  return `${start.hour12}:${start.minutes}–${end.hour12}:${end.minutes} ${end.period} · ${duration} h`;
}

/**
 * Construye un Date real en el día base a partir de una hora decimal (ej. 10.5 -> 10:30:00).
 */
export function decimalHourToDate(baseDate: Date, decimalHour: number): Date {
  const totalMinutes = Math.round(decimalHour * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const result = new Date(baseDate);
  result.setHours(hours, minutes, 0, 0);
  return result;
}

export function formatDateTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const day = date.getDate();
  const month = SHORT_MONTHS_ES[date.getMonth()];
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} · ${hours}:${minutes}`;
}

export function formatIsoTimeRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return '—';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  const startStr = `${pad(start.getHours())}:${pad(start.getMinutes())}`;
  const endStr = `${pad(end.getHours())}:${pad(end.getMinutes())}`;
  const hours = Number(
    ((end.getTime() - start.getTime()) / 3_600_000).toFixed(1),
  );
  return `${startStr}–${endStr} · ${hours} h`;
}

export function toLocalDateTimeInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}
