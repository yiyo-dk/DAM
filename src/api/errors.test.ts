import { describe, expect, it } from 'vitest';
import {
  createDamError,
  DAM_ERROR_MESSAGES,
  parseDamError,
  type DamErrorCode,
} from './errors';

describe('errors — createDamError & parseDamError', () => {
  it('mapea todos los códigos DAM_* conocidos con su mensaje y banderas', () => {
    const refreshCodes: DamErrorCode[] = [
      'DAM_STALE_VERSION',
      'DAM_OVERLAP_NURSE',
      'DAM_OVERLAP_MACHINE',
      'DAM_NOT_FOUND',
      'DAM_INVALID_TRANSITION',
      'DAM_MACHINE_UNAVAILABLE',
      'DAM_EDIT_LOCKED',
    ];

    for (const code of refreshCodes) {
      const err = createDamError(code);
      expect(err.code).toBe(code);
      expect(err.message).toBe(DAM_ERROR_MESSAGES[code]);
      expect(err.shouldRefreshBoard).toBe(true);
    }

    expect(createDamError('DAM_NETWORK_ERROR').retryable).toBe(true);
    expect(createDamError('DAM_STALE_VERSION').retryable).toBe(true);
    expect(createDamError('DAM_FORBIDDEN').retryable).toBe(false);
    expect(createDamError('DAM_FORBIDDEN').shouldRefreshBoard).toBe(false);
  });

  it('extrae códigos DAM_* desde errores planos y objetos PostgREST', () => {
    expect(parseDamError('ERROR: DAM_OVERLAP_NURSE').code).toBe(
      'DAM_OVERLAP_NURSE',
    );
    expect(
      parseDamError({
        message: 'rpc failed',
        details: 'DAM_STALE_VERSION',
        hint: 'refresh board',
      }).code,
    ).toBe('DAM_STALE_VERSION');
    expect(parseDamError({ message: 'DAM_EDIT_LOCKED' }).code).toBe(
      'DAM_EDIT_LOCKED',
    );
    expect(parseDamError({ message: 'DAM_INVALID_FILE_TYPE' }).code).toBe(
      'DAM_INVALID_FILE_TYPE',
    );
  });

  it('traduce constraints GiST, RLS, Storage, JWT y red a códigos DAM_*', () => {
    expect(
      parseDamError({
        message:
          'conflicting key value violates exclusion constraint "therapies_no_nurse_overlap"',
      }).code,
    ).toBe('DAM_OVERLAP_NURSE');

    expect(
      parseDamError({
        message:
          'conflicting key value violates exclusion constraint "therapies_no_machine_overlap"',
      }).code,
    ).toBe('DAM_OVERLAP_MACHINE');

    expect(
      parseDamError({ message: 'violates check constraint window_end > window_start' })
        .code,
    ).toBe('DAM_INVALID_TIME_RANGE');

    expect(
      parseDamError({
        message: 'new row violates row-level security policy for table "therapies"',
      }).code,
    ).toBe('DAM_FORBIDDEN');

    expect(
      parseDamError({ message: 'mime type text/plain is not supported' }).code,
    ).toBe('DAM_INVALID_FILE_TYPE');

    expect(
      parseDamError({ message: 'The object exceeded the maximum allowed size' })
        .code,
    ).toBe('DAM_FILE_TOO_LARGE');

    expect(parseDamError({ message: 'JWT expired' }).code).toBe(
      'DAM_AUTH_REQUIRED',
    );

    expect(parseDamError(new TypeError('Failed to fetch')).code).toBe(
      'DAM_NETWORK_ERROR',
    );

    expect(parseDamError({ message: 'unexpected crash' }).code).toBe(
      'DAM_UNKNOWN_ERROR',
    );
  });
});
