import { describe, expect, it } from 'vitest';
import {
  ecoSavings,
  isValidTrip,
  nextDepartureIso,
  parseTrip,
  requiredChargingHours,
  requiredEnergyKwh,
} from './smartDeparture';

const trip = { distanceKm: 150, consumptionKwhPer100Km: 15, chargerPowerKw: 11 };

describe('Smart Departure calculations', () => {
  it('computes trip energy as distance × consumption / 100', () => {
    expect(requiredEnergyKwh(trip)).toBeCloseTo(22.5);
  });

  it('rounds the charging time up to whole hours', () => {
    // 22.5 kWh / 11 kW = 2.05 h -> 3 h
    expect(requiredChargingHours(trip)).toBe(3);
    // exactly 2 h stays 2 h
    expect(requiredChargingHours({ distanceKm: 100, consumptionKwhPer100Km: 22, chargerPowerKw: 11 })).toBe(2);
    // tiny trips still need at least 1 h
    expect(requiredChargingHours({ distanceKm: 1, consumptionKwhPer100Km: 15, chargerPowerKw: 22 })).toBe(1);
  });

  it('parses comma decimals and rejects non-positive input', () => {
    const parsed = parseTrip({ departureTime: '07:00', distanceKm: '150', consumption: '15,5', chargerPowerKw: '11' });
    expect(parsed.consumptionKwhPer100Km).toBe(15.5);
    expect(isValidTrip(parsed)).toBe(true);
    expect(isValidTrip({ ...parsed, chargerPowerKw: 0 })).toBe(false);
    expect(isValidTrip(parseTrip({ departureTime: '07:00', distanceKm: '', consumption: 'abc', chargerPowerKw: '11' }))).toBe(false);
  });
});

describe('nextDepartureIso', () => {
  it('uses today when the departure leaves room for charging', () => {
    const now = new Date('2026-12-01T01:00:00Z');
    expect(nextDepartureIso('07:00', 3, now)).toBe('2026-12-01T07:00:00.000Z');
  });

  it('moves to tomorrow when today is too late for the required charging time', () => {
    const now = new Date('2026-12-01T20:00:00Z');
    expect(nextDepartureIso('07:00', 3, now)).toBe('2026-12-02T07:00:00.000Z');
  });

  it('returns null for an invalid time', () => {
    expect(nextDepartureIso('', 3)).toBeNull();
  });
});

describe('ecoSavings', () => {
  it('scales CO₂ and money savings by the clean-energy share of the window', () => {
    const full = ecoSavings(22.5, 100);
    expect(full.co2Grams).toBeCloseTo(22.5 * 350);
    expect(full.savedPln).toBeCloseTo(22.5 * 0.7);

    const half = ecoSavings(22.5, 50);
    expect(half.co2Grams).toBeCloseTo(full.co2Grams / 2);
    expect(half.savedPln).toBeCloseTo(full.savedPln / 2);
  });

  it('clamps out-of-range percentages', () => {
    expect(ecoSavings(10, -5).co2Grams).toBe(0);
    expect(ecoSavings(10, 140).co2Grams).toBeCloseTo(10 * 350);
  });
});
