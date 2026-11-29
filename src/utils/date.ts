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
