import { describe, expect, it } from 'vitest';
import {
  addDaysToKey,
  compareDateKeys,
  formatCalendarDate,
  formatIsoDate,
  formatRelativeDayLabel,
  getWeekDateKeys,
  isValidIsoDate,
  parseIsoDate,
  scheduledRangeToLocalDayHours,
} from './date';

describe('date utils — navegación y claves de días calendario', () => {
  it('parsea YYYY-MM-DD en hora local sin desfase UTC y valida fechas inválidas', () => {
    const parsed = parseIsoDate('2026-12-03');
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(11);
    expect(parsed.getDate()).toBe(3);
    expect(formatIsoDate(parsed)).toBe('2026-12-03');

    expect(isValidIsoDate('2026-12-03')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('not-a-date')).toBe(false);
    expect(isValidIsoDate('')).toBe(false);
  });

  it('suma/resta días cruzando cambio de mes y año correctamente', () => {
    expect(addDaysToKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToKey('2027-01-01', -1)).toBe('2026-12-31');
    expect(compareDateKeys('2026-12-02', '2026-12-03')).toBe(-1);
    expect(compareDateKeys('2026-12-03', '2026-12-03')).toBe(0);
    expect(compareDateKeys('2026-12-04', '2026-12-03')).toBe(1);
  });

  it('construye la semana Lun–Dom correctamente incluso cuando el día seleccionado es domingo', () => {
    // 2026-12-03 es jueves -> semana Lun 30 Nov .. Dom 6 Dic
    expect(getWeekDateKeys('2026-12-03')).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);

    // 2026-12-06 es domingo -> misma semana Lun 30 Nov .. Dom 6 Dic
    expect(getWeekDateKeys('2026-12-06')).toEqual([
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
  });

  it('formatea etiquetas relativas y años cuando cambia el año respecto a la referencia', () => {
    expect(formatRelativeDayLabel('2026-12-03', '2026-12-03')).toBe('Hoy');
    expect(formatRelativeDayLabel('2026-12-04', '2026-12-03')).toBe('Mañana');
    expect(formatRelativeDayLabel('2026-12-02', '2026-12-03')).toBe('Ayer');
    expect(formatRelativeDayLabel('2026-12-07', '2026-12-03')).toBeNull();

    const ref = parseIsoDate('2026-12-03');
    expect(formatCalendarDate(parseIsoDate('2026-12-04'), ref)).toBe('Vie 4 Dic');
    expect(formatCalendarDate(parseIsoDate('2027-01-05'), ref)).toBe(
      'Mar 5 Ene 2027',
    );
  });

  it('convierte rangos programados a dateKey y horas decimales locales', () => {
    const start = new Date(2026, 11, 4, 9, 30, 0, 0).toISOString();
    const end = new Date(2026, 11, 4, 11, 30, 0, 0).toISOString();
    expect(scheduledRangeToLocalDayHours(start, end)).toEqual({
      dateKey: '2026-12-04',
      startHour: 9.5,
      endHour: 11.5,
    });
  });
});
