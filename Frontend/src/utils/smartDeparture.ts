import { addHours, addMinutes, isValid, set } from 'date-fns';

/** Longest charging session supported by the optimizer and booking rules. */
export const MAX_CHARGING_HOURS = 6;

/** Documented assumptions behind the Eco-Savings estimate. */
export const GRID_CO2_G_PER_KWH = 400; // average UK grid, dirty mix
export const CLEAN_CO2_G_PER_KWH = 50; // clean sources
export const PEAK_TARIFF_PLN_PER_KWH = 1.5; // dynamic tariff, peak
export const CLEAN_TARIFF_PLN_PER_KWH = 0.8; // dynamic tariff, clean energy

export interface TripInputs {
  distanceKm: number;
  consumptionKwhPer100Km: number;
  chargerPowerKw: number;
}

/** Raw form values (strings, as typed by the user). */
export interface SmartDepartureValues {
  departureTime: string;
  distanceKm: string;
  consumption: string;
  chargerPowerKw: string;
}

/** Parses form strings into numbers; accepts both "." and "," as decimal separator. */
export function parseTrip(values: SmartDepartureValues): TripInputs {
  const num = (raw: string) => Number(raw.replace(',', '.'));
  return {
    distanceKm: num(values.distanceKm),
    consumptionKwhPer100Km: num(values.consumption),
    chargerPowerKw: num(values.chargerPowerKw),
  };
}

export function isValidTrip({ distanceKm, consumptionKwhPer100Km, chargerPowerKw }: TripInputs): boolean {
  return (
    Number.isFinite(distanceKm) &&
    Number.isFinite(consumptionKwhPer100Km) &&
    Number.isFinite(chargerPowerKw) &&
    distanceKm > 0 &&
    consumptionKwhPer100Km > 0 &&
    chargerPowerKw > 0
  );
}

/** Energy needed for the trip: distance × consumption / 100. */
export function requiredEnergyKwh(trip: TripInputs): number {
  return (trip.distanceKm * trip.consumptionKwhPer100Km) / 100;
}

/** Whole hours of charging needed at the given charger power (rounded up, at least 1). */
export function requiredChargingHours(trip: TripInputs): number {
  return Math.max(1, Math.ceil(requiredEnergyKwh(trip) / trip.chargerPowerKw));
}

/**
 * Next occurrence of a local "HH:mm" departure that leaves room for the charging session
 * (plus one 30-minute slot of rounding margin); otherwise the same time tomorrow.
 */
export function nextDepartureIso(timeHHmm: string, requiredHours: number, now: Date = new Date()): string | null {
  const [hours, minutes] = timeHHmm.split(':').map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) {
    return null;
  }
  let candidate = set(now, { hours, minutes, seconds: 0, milliseconds: 0 });
  if (!isValid(candidate)) {
    return null;
  }
  const earliestFeasible = addMinutes(addHours(now, requiredHours), 30);
  if (candidate < earliestFeasible) {
    candidate = addHours(candidate, 24);
  }
  return candidate.toISOString();
}

export interface EcoSavings {
  co2Grams: number;
  savedPln: number;
}

/**
 * Estimated savings of charging in a window with the given clean-energy share versus
 * charging from the average (dirty) grid at peak tariff. Scaled by the window's clean share.
 */
export function ecoSavings(energyKwh: number, cleanEnergyPercentage: number): EcoSavings {
  const share = Math.min(100, Math.max(0, cleanEnergyPercentage)) / 100;
  return {
    co2Grams: energyKwh * (GRID_CO2_G_PER_KWH - CLEAN_CO2_G_PER_KWH) * share,
    savedPln: energyKwh * (PEAK_TARIFF_PLN_PER_KWH - CLEAN_TARIFF_PLN_PER_KWH) * share,
  };
}
