const SHORT_WEEKDAYS_ES = [
  'Dom',
  'Lun',
  'Mar',
  'Mié',
  'Jue',
  'Vie',
  'Sáb',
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

export function formatCalendarDate(date: Date): string {
  const weekday = SHORT_WEEKDAYS_ES[date.getDay()];
  const day = date.getDate();
  const month = SHORT_MONTHS_ES[date.getMonth()];
  return `${weekday} ${day} ${month}`;
}

export function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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
