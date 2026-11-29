import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { format, isValid, parseISO } from 'date-fns';
import { pl } from 'date-fns/locale';
import { ArrowRight, Sparkles } from 'lucide-react';
import { ApiError } from '../../api/apiClient';
import type { ChargingWindowResponse } from '../../api/types';
import { useChargingWindow } from '../../hooks/useChargingWindow';
import { useSmartChargingWindow } from '../../hooks/useSmartChargingWindow';
import {
  MAX_CHARGING_HOURS,
  isValidTrip,
  nextDepartureIso,
  parseTrip,
  requiredChargingHours,
  requiredEnergyKwh,
  type SmartDepartureValues,
} from '../../utils/smartDeparture';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { ErrorAlert, Skeleton } from '../ui/Feedback';
import { EcoSavingsPanel } from './EcoSavingsPanel';
import { SmartDepartureForm } from './SmartDepartureForm';

interface ChargingWindowOptimizerProps {
  onApplyWindowToBooking: (startIso: string, durationHours: number) => void;
}

type Mode = 'hours' | 'trip';

const MODES: Array<{ id: Mode; label: string }> = [
  { id: 'hours', label: 'Wybierz godziny' },
  { id: 'trip', label: 'Zaplanuj pod wyjazd' },
];

const HOURS = [1, 2, 3, 4, 5, 6];
const EASE = [0.22, 1, 0.36, 1] as const;

const DEFAULT_TRIP: SmartDepartureValues = {
  departureTime: '07:00',
  distanceKm: '150',
  consumption: '15',
  chargerPowerKw: '11',
};

function hoursLabel(hours: number): string {
  return `${hours} ${hours === 1 ? 'godzina' : hours <= 4 ? 'godziny' : 'godzin'}`;
}

function splitDateTime(iso: string): { time: string; day: string } {
  const parsed = parseISO(iso);
  if (!isValid(parsed)) {
    return { time: iso, day: '' };
  }
  return { time: format(parsed, 'HH:mm'), day: format(parsed, 'EEE, dd MMM', { locale: pl }) };
}

function WindowResult({
  data,
  durationHours,
  departureIso,
  onReserve,
}: {
  data: ChargingWindowResponse;
  durationHours: number;
  departureIso?: string | null;
  onReserve: (startIso: string, durationHours: number) => void;
}) {
  const start = splitDateTime(data.startTime);
  const end = splitDateTime(data.endTime);
  const departure = departureIso ? splitDateTime(departureIso) : null;

  return (
    <div className="flex h-full flex-col justify-between gap-6">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${data.startTime}-${data.endTime}`}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
          transition={{ duration: 0.28, ease: EASE }}
          className="grid gap-6 sm:grid-cols-[1fr_auto] sm:items-end"
        >
          <div>
            <p className="sr-only">
              Rekomendowane okno: od {start.day} {start.time} do {end.day} {end.time}.
            </p>
            <div
              className="display flex flex-wrap items-baseline gap-x-3 text-[2.75rem] font-bold leading-none text-ink sm:text-6xl"
              aria-hidden="true"
            >
              <span className="num">{start.time}</span>
              <span className="text-muted">→</span>
              <span className="num">{end.time}</span>
            </div>
            <p className="mt-3 text-sm text-muted" aria-hidden="true">
              <span className="capitalize">{start.day}</span>
              {start.day !== end.day ? (
                <>
                  {' '}
                  → <span className="capitalize">{end.day}</span>
                </>
              ) : null}
            </p>
            {departure ? (
              <p className="mt-1 text-sm text-muted">
                Odjazd: <span className="num text-ink">{departure.time}</span>{' '}
                <span className="capitalize">({departure.day})</span>
              </p>
            ) : null}
          </div>

          <div className="sm:text-right">
            <p className="text-[13px] text-muted">Średni udział czystej energii</p>
            <p className="num text-4xl font-bold leading-tight text-volt-ink">
              {data.cleanEnergyPercentage.toFixed(1)}%
            </p>
          </div>
        </motion.div>
      </AnimatePresence>

      <Button
        variant="primary"
        onClick={() => onReserve(data.startTime, durationHours)}
        className="w-full sm:w-auto sm:self-start"
      >
        Zarezerwuj to okno
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );
}

export function ChargingWindowOptimizer({ onApplyWindowToBooking }: ChargingWindowOptimizerProps) {
  const [mode, setMode] = useState<Mode>('hours');
  const [hours, setHours] = useState<number>(3);
  const [tripValues, setTripValues] = useState<SmartDepartureValues>(DEFAULT_TRIP);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const isTrip = mode === 'trip';

  // Mode 1: user-chosen duration.
  const manual = useChargingWindow(hours, !isTrip);

  // Mode 2: duration derived from the trip, window must end before departure.
  const trip = parseTrip(tripValues);
  const tripValid = isValidTrip(trip);
  const neededHours = tripValid ? requiredChargingHours(trip) : null;
  const energyKwh = tripValid ? requiredEnergyKwh(trip) : null;
  const smartHours = neededHours !== null && neededHours <= MAX_CHARGING_HOURS ? neededHours : null;
  // Computed from `now` once per input change, so the query key stays stable between renders.
  const departureIso = useMemo(
    () => (smartHours !== null ? nextDepartureIso(tripValues.departureTime, smartHours) : null),
    [smartHours, tripValues.departureTime],
  );
  const smart = useSmartChargingWindow(isTrip ? smartHours : null, isTrip ? departureIso : null);

  const active = isTrip ? smart : manual;
  const data = active.data;
  const waiting = isTrip ? smart.isLoading : manual.isPending;
  const durationHours = isTrip ? (smartHours ?? 0) : hours;

  const errorMessage =
    active.error instanceof ApiError
      ? active.error.detail
      : 'Nie udało się wyznaczyć optymalnego okna ładowania.';

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') {
      return;
    }
    event.preventDefault();
    const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + MODES.length) % MODES.length;
    setMode(MODES[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <Card labelledBy="window-heading" className="lg:p-9">
      <CardHeader
        id="window-heading"
        icon={<Sparkles className="h-5 w-5" />}
        title="Najlepsze okno ładowania"
        subtitle={
          isTrip
            ? 'Podaj godzinę odjazdu i trasę. Wyliczymy potrzebny czas ładowania i znajdziemy najczystsze okno, które skończy się przed wyjazdem.'
            : 'Ciągły przedział z najwyższym udziałem czystej energii w prognozie na jutro i pojutrze. Może przechodzić przez północ.'
        }
        action={data?.partialData ? <Badge variant="grid">Prognoza częściowa</Badge> : null}
      />

      <div
        role="tablist"
        aria-label="Sposób planowania ładowania"
        className="mb-8 inline-grid grid-cols-2 gap-1 rounded-control border border-line-strong bg-surface-2 p-1"
      >
        {MODES.map((item, index) => {
          const selected = item.id === mode;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={`window-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls="window-panel"
              tabIndex={selected ? 0 : -1}
              onClick={() => setMode(item.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className={`h-10 rounded-[4px] px-4 text-sm font-semibold transition-colors ${
                selected ? 'bg-volt text-volt-on' : 'text-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      <div
        id="window-panel"
        role="tabpanel"
        aria-labelledby={`window-tab-${mode}`}
        className="grid gap-8 lg:grid-cols-12 lg:gap-12"
      >
        <div className={isTrip ? 'lg:col-span-5' : 'lg:col-span-4'}>
          {isTrip ? (
            <SmartDepartureForm values={tripValues} onChange={setTripValues} />
          ) : (
            <>
              <div className="mb-1 flex items-baseline justify-between gap-3">
                <label htmlFor="charging-hours-slider" className="text-sm font-medium text-ink">
                  Czas ładowania
                </label>
                <span className="num text-sm font-semibold text-volt-ink" aria-hidden="true">
                  {hoursLabel(hours)}
                </span>
              </div>

              <input
                id="charging-hours-slider"
                type="range"
                min={1}
                max={6}
                step={1}
                value={hours}
                aria-valuetext={hoursLabel(hours)}
                onChange={(event) => setHours(Number(event.target.value))}
                className="w-full"
              />

              <div
                role="group"
                aria-label="Szybki wybór czasu ładowania"
                className="mt-2 grid grid-cols-6 gap-1.5"
              >
                {HOURS.map((step) => {
                  const selected = hours === step;
                  return (
                    <button
                      key={step}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setHours(step)}
                      className={`num h-10 rounded-control border text-[13px] font-semibold transition-colors ${
                        selected
                          ? 'border-volt-ink bg-volt text-volt-on'
                          : 'border-line-strong text-muted hover:bg-surface-2 hover:text-ink'
                      }`}
                    >
                      {step}h
                    </button>
                  );
                })}
              </div>

              <p className="mt-4 text-xs text-muted">Czas lokalny przeglądarki. Dane prognozy w UTC.</p>
            </>
          )}
        </div>

        <div className={isTrip ? 'lg:col-span-7' : 'lg:col-span-8'} aria-live="polite" aria-atomic="true">
          {isTrip && smartHours === null ? (
            <p className="rounded-panel border border-dashed border-line-strong px-4 py-10 text-center text-sm text-muted">
              {tripValid
                ? 'Skróć dystans lub zwiększ moc ładowarki, aby zmieścić się w limicie 6 godzin.'
                : 'Wypełnij formularz, a pokażemy najczystsze okno przed odjazdem.'}
            </p>
          ) : waiting ? (
            <Skeleton className="h-44 w-full" />
          ) : active.isError ? (
            <ErrorAlert
              title="Nie udało się wyliczyć okna"
              message={errorMessage}
              onRetry={() => void active.refetch()}
            />
          ) : data ? (
            <WindowResult
              data={data}
              durationHours={durationHours}
              departureIso={isTrip ? departureIso : null}
              onReserve={onApplyWindowToBooking}
            />
          ) : null}
        </div>
      </div>

      {isTrip && data && energyKwh !== null && smartHours !== null ? (
        <EcoSavingsPanel energyKwh={energyKwh} cleanEnergyPercentage={data.cleanEnergyPercentage} />
      ) : null}
    </Card>
  );
}
