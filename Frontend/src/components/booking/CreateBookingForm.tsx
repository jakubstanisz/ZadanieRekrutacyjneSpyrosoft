import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle } from 'lucide-react';
import { ApiError } from '../../api/apiClient';
import type { Charger } from '../../api/types';
import { useCreateBookingMutation } from '../../hooks/useBookings';
import {
  computeEndIsoFromLocalInput,
  defaultStartInputValue,
  formatLocalDateTime,
  toLocalInputValue,
} from '../../utils/dateUtils';
import { Button } from '../ui/Button';
import { CONTROL_CLASSES, Field } from '../ui/Field';

export interface PrefilledWindow {
  startTime: string;
  durationHours: number;
  nonce: number;
}

interface CreateBookingFormProps {
  chargers: Charger[];
  selectedChargerId: string | null;
  onSelectCharger: (chargerId: string) => void;
  prefilledWindow: PrefilledWindow | null;
}

export function CreateBookingForm({
  chargers,
  selectedChargerId,
  onSelectCharger,
  prefilledWindow,
}: CreateBookingFormProps) {
  const [startLocal, setStartLocal] = useState<string>(defaultStartInputValue);
  const [durationHours, setDurationHours] = useState<number>(2);
  const [clientError, setClientError] = useState<string | null>(null);

  const mutation = useCreateBookingMutation();

  useEffect(() => {
    if (!prefilledWindow) {
      return;
    }
    const localFormatted = toLocalInputValue(prefilledWindow.startTime);
    if (localFormatted) {
      setStartLocal(localFormatted);
    }
    setDurationHours(prefilledWindow.durationHours);
    setClientError(null);
  }, [prefilledWindow]);

  const computedEndIso = useMemo(
    () => computeEndIsoFromLocalInput(startLocal, durationHours),
    [startLocal, durationHours],
  );

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setClientError(null);

    if (!selectedChargerId) {
      setClientError('Wybierz ładowarkę przed utworzeniem rezerwacji.');
      return;
    }

    const startDate = new Date(startLocal);
    if (Number.isNaN(startDate.getTime())) {
      setClientError('Podaj poprawną datę i godzinę rozpoczęcia.');
      return;
    }

    if (startDate.getTime() < Date.now()) {
      setClientError('Rezerwacja nie może zaczynać się w przeszłości.');
      return;
    }

    const endIso = computeEndIsoFromLocalInput(startLocal, durationHours);
    if (!endIso) {
      setClientError('Nie udało się wyliczyć godziny zakończenia.');
      return;
    }

    mutation.mutate({
      chargerId: selectedChargerId,
      startTime: startDate.toISOString(),
      endTime: endIso,
    });
  };

  const serverError =
    mutation.isError && mutation.error instanceof ApiError
      ? mutation.error.status === 409
        ? 'Ten termin koliduje z inną rezerwacją na wybranej ładowarce. Wybierz inny przedział.'
        : mutation.error.detail
      : null;

  const displayedError = clientError || serverError;

  return (
    <form onSubmit={handleSubmit} noValidate={false}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="booking-charger" label="Ładowarka" className="sm:col-span-2">
          <select
            id="booking-charger"
            value={selectedChargerId ?? ''}
            onChange={(event) => onSelectCharger(event.target.value)}
            className={CONTROL_CLASSES}
          >
            {chargers.map((charger) => (
              <option key={charger.id} value={charger.id}>
                {charger.name} ({charger.powerKw} kW)
              </option>
            ))}
          </select>
        </Field>

        <Field id="booking-start" label="Data i godzina rozpoczęcia">
          <input
            id="booking-start"
            type="datetime-local"
            value={startLocal}
            onChange={(event) => {
              setStartLocal(event.target.value);
              setClientError(null);
            }}
            required
            aria-invalid={displayedError ? true : undefined}
            aria-describedby={displayedError ? 'booking-error' : undefined}
            className={`${CONTROL_CLASSES} num`}
          />
        </Field>

        <Field id="booking-duration" label="Czas trwania (1–6 h)">
          <select
            id="booking-duration"
            value={durationHours}
            onChange={(event) => setDurationHours(Number(event.target.value))}
            className={CONTROL_CLASSES}
          >
            {[1, 2, 3, 4, 5, 6].map((h) => (
              <option key={h} value={h}>
                {h} {h === 1 ? 'godzina' : h <= 4 ? 'godziny' : 'godzin'}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <p className="text-[13px] text-muted">
          Koniec ładowania:{' '}
          <span className="num font-semibold text-ink">
            {computedEndIso ? formatLocalDateTime(computedEndIso) : '—'}
          </span>
        </p>

        <Button
          type="submit"
          variant="primary"
          loading={mutation.isPending}
          disabled={!selectedChargerId}
        >
          {mutation.isPending ? 'Rezerwowanie…' : 'Zarezerwuj termin'}
        </Button>
      </div>

      <div aria-live="assertive">
        {displayedError ? (
          <div
            id="booking-error"
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-control border border-danger/50 bg-danger/10 px-3 py-2.5 text-sm text-ink"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
            <span>{displayedError}</span>
          </div>
        ) : null}
      </div>
    </form>
  );
}
