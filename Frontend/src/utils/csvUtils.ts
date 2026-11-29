import { format, isValid, parseISO } from 'date-fns';
import type { Booking } from '../api/types';

const UTF8_BOM = '﻿';
/** Semicolon is the default list separator in Polish (and most European) Excel locales. */
export const DELIMITER = ';';
const LINE_BREAK = '\r\n';

const HEADERS = [
  'ID Rezerwacji',
  'Ładowarka',
  'Lokalizacja',
  'Data i godzina startu',
  'Data i godzina zakończenia',
  'Czas trwania (h)',
];

function formatCsvDate(iso: string): string {
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, 'dd.MM.yyyy HH:mm') : iso;
}

/**
 * RFC 4180 escaping: wraps a value in quotes when it contains a semicolon, comma, quotes or line
 * breaks (both separators are covered, so changing DELIMITER stays safe), and doubles inner quotes. Values starting with =, +, -, @ are prefixed with an
 * apostrophe so spreadsheets do not evaluate them as formulas (CSV injection).
 */
export function escapeCsvValue(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",;\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function bookingsToCsv(bookings: Booking[]): string {
  const rows = bookings.map((booking) => [
    booking.id,
    booking.chargerName,
    booking.chargerLocation,
    formatCsvDate(booking.startTime),
    formatCsvDate(booking.endTime),
    booking.durationHours,
  ]);
  const lines = [HEADERS, ...rows].map((row) => row.map(escapeCsvValue).join(DELIMITER));
  return UTF8_BOM + lines.join(LINE_BREAK) + LINE_BREAK;
}

/** Builds a CSV of the given bookings and triggers a browser download (Blob + hidden anchor). */
export function exportBookingsToCsv(bookings: Booking[]): void {
  const blob = new Blob([bookingsToCsv(bookings)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `rezerwacje-${format(new Date(), 'yyyy-MM-dd')}.csv`;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke on the next tick so the download has started in every browser.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
