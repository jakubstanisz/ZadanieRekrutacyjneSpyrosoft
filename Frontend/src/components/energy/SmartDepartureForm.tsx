import { useId, type ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { CONTROL_CLASSES, Field } from '../ui/Field';
import {
  MAX_CHARGING_HOURS,
  isValidTrip,
  requiredChargingHours,
  requiredEnergyKwh,
  type TripInputs,
} from '../../utils/smartDeparture';

export interface SmartDepartureValues {
  departureTime: string;
  distanceKm: string;
  consumption: string;
  chargerPowerKw: string;
}

interface SmartDepartureFormProps {
  values: SmartDepartureValues;
  onChange: (next: SmartDepartureValues) => void;
}

export function parseTrip(values: SmartDepartureValues): TripInputs {
  const num = (raw: string) => Number(raw.replace(',', '.'));
  return {
    distanceKm: num(values.distanceKm),
    consumptionKwhPer100Km: num(values.consumption),
    chargerPowerKw: num(values.chargerPowerKw),
  };
}

const plNumber = (value: number, digits = 1) =>
  value.toLocaleString('pl-PL', { minimumFractionDigits: 0, maximumFractionDigits: digits });

function NumberField({
  id,
  label,
  hint,
  value,
  onChange,
  min,
  max,
  step,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  min: number;
  max: number;
  step: number;
}): ReactNode {
  return (
    <Field id={id} label={label} hint={hint}>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={`${id}-hint`}
        className={`${CONTROL_CLASSES} num`}
      />
    </Field>
  );
}

export function SmartDepartureForm({ values, onChange }: SmartDepartureFormProps) {
  const uid = useId();
  const trip = parseTrip(values);
  const valid = isValidTrip(trip);
  const energy = valid ? requiredEnergyKwh(trip) : null;
  const hours = valid ? requiredChargingHours(trip) : null;
  const tooLong = hours !== null && hours > MAX_CHARGING_HOURS;

  const set = (patch: Partial<SmartDepartureValues>) => onChange({ ...values, ...patch });

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${uid}-time`} label="Godzina odjazdu" hint="Najbliższy możliwy termin; okno skończy się przed nią.">
          <input
            id={`${uid}-time`}
            type="time"
            value={values.departureTime}
            required
            onChange={(event) => set({ departureTime: event.target.value })}
            aria-describedby={`${uid}-time-hint`}
            className={`${CONTROL_CLASSES} num`}
          />
        </Field>
        <NumberField
          id={`${uid}-distance`}
          label="Dystans do przejechania (km)"
          hint="Np. 150 km."
          value={values.distanceKm}
          onChange={(distanceKm) => set({ distanceKm })}
          min={1}
          max={2000}
          step={1}
        />
        <NumberField
          id={`${uid}-consumption`}
          label="Zużycie auta (kWh/100 km)"
          hint="Typowo 13–20 kWh/100 km."
          value={values.consumption}
          onChange={(consumption) => set({ consumption })}
          min={5}
          max={60}
          step={0.5}
        />
        <NumberField
          id={`${uid}-power`}
          label="Moc ładowarki (kW)"
          hint="Np. 11 kW (wallbox) lub 22 kW."
          value={values.chargerPowerKw}
          onChange={(chargerPowerKw) => set({ chargerPowerKw })}
          min={1}
          max={350}
          step={1}
        />
      </div>

      <div aria-live="polite" className="mt-4 min-h-[1.5rem]">
        {!valid ? (
          <p className="text-[13px] text-muted">Uzupełnij dystans, zużycie i moc ładowarki wartościami większymi od zera.</p>
        ) : tooLong ? (
          <p role="alert" className="flex items-start gap-2 rounded-control border border-danger/50 bg-danger/10 px-3 py-2.5 text-sm text-ink">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
            <span>
              Wymagane {hours} h ładowania przekracza limit {MAX_CHARGING_HOURS} h. Zwiększ moc ładowarki lub skróć dystans.
            </span>
          </p>
        ) : (
          <p className="text-[13px] text-muted">
            Potrzeba <span className="num font-semibold text-ink">{plNumber(energy ?? 0)} kWh</span> →{' '}
            <span className="num font-semibold text-ink">{hours} h ładowania</span>
          </p>
        )}
      </div>
    </div>
  );
}
