import { describe, expect, it } from 'vitest';
import type { Booking } from '../api/types';
import { DELIMITER, bookingsToCsv, escapeCsvValue } from './csvUtils';

const booking = (overrides: Partial<Booking>): Booking => ({
  id: 'b-1',
  chargerId: 'c-1',
  chargerName: 'Hub-Alpha 150kW',
  chargerLocation: 'London',
  userId: 'u-1',
  startTime: '2026-12-01T06:00:00Z',
  endTime: '2026-12-01T09:00:00Z',
  durationHours: 3,
  createdAt: '2026-11-30T10:00:00Z',
  ...overrides,
});

describe('bookingsToCsv', () => {
  it('starts with a UTF-8 BOM so Excel reads Polish characters', () => {
    expect(bookingsToCsv([]).charCodeAt(0)).toBe(0xfeff);
  });

  it('uses semicolon-separated headers and readable dates', () => {
    const lines = bookingsToCsv([booking({})]).slice(1).split('\r\n');
    expect(DELIMITER).toBe(';');
    expect(lines[0]).toBe(
      'ID Rezerwacji;Ładowarka;Lokalizacja;Data i godzina startu;Data i godzina zakończenia;Czas trwania (h)',
    );
    expect(lines[1]).toBe('b-1;Hub-Alpha 150kW;London;01.12.2026 06:00;01.12.2026 09:00;3');
  });
});

describe('escapeCsvValue', () => {
  it('quotes values containing separators or quotes and doubles inner quotes', () => {
    expect(escapeCsvValue('Łódź; ul. Żółta 1')).toBe('"Łódź; ul. Żółta 1"');
    expect(escapeCsvValue('Hub, Alpha')).toBe('"Hub, Alpha"');
    expect(escapeCsvValue('Hub "Alpha"')).toBe('"Hub ""Alpha"""');
  });

  it('neutralises spreadsheet formulas (CSV injection)', () => {
    expect(escapeCsvValue('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvValue('@cmd')).toBe("'@cmd");
  });

  it('keeps plain values and numbers untouched', () => {
    expect(escapeCsvValue('Kraków')).toBe('Kraków');
    expect(escapeCsvValue(3)).toBe('3');
    expect(escapeCsvValue(null)).toBe('');
  });
});
