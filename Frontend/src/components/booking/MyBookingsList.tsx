import { AnimatePresence, motion } from 'framer-motion';
import { CalendarCheck2, FileSpreadsheet, MapPin, Trash2 } from 'lucide-react';
import { ApiError } from '../../api/apiClient';
import { useCancelBookingMutation, useMyBookings } from '../../hooks/useBookings';
import { exportBookingsToCsv } from '../../utils/csvUtils';
import { formatLocalDateTime } from '../../utils/dateUtils';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { ErrorAlert, Skeleton } from '../ui/Feedback';

export function MyBookingsList() {
  const { data: bookings, isPending, isError, error, refetch } = useMyBookings();
  const cancelMutation = useCancelBookingMutation();

  const errorMessage =
    error instanceof ApiError ? error.detail : 'Nie udało się pobrać listy Twoich rezerwacji.';

  return (
    <Card labelledBy="my-bookings-heading">
      <CardHeader
        id="my-bookings-heading"
        icon={<CalendarCheck2 className="h-5 w-5" />}
        title="Moje rezerwacje"
        subtitle="Aktywne rezerwacje przypisane do Twojego konta."
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {bookings ? <Badge variant="neutral">{bookings.length} szt.</Badge> : null}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => bookings && exportBookingsToCsv(bookings)}
              disabled={!bookings || bookings.length === 0}
              title={
                bookings && bookings.length > 0
                  ? 'Pobierz rezerwacje jako plik CSV (Excel, Arkusze Google)'
                  : 'Brak rezerwacji do wyeksportowania'
              }
            >
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                <span className="sr-only sm:not-sr-only">Eksportuj do</span> CSV
              </span>
            </Button>
          </div>
        }
      />

      {isPending ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : isError ? (
        <ErrorAlert
          title="Błąd wczytywania rezerwacji"
          message={errorMessage}
          onRetry={() => void refetch()}
        />
      ) : bookings && bookings.length === 0 ? (
        <p className="rounded-panel border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">
          Nie masz jeszcze żadnych rezerwacji. Wybierz ładowarkę obok lub użyj rekomendowanego okna
          ładowania.
        </p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          <AnimatePresence initial={false}>
            {bookings?.map((booking) => {
              const isCancelling =
                cancelMutation.isPending && cancelMutation.variables === booking.id;

              return (
                <motion.li
                  key={booking.id}
                  layout="position"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, height: 0, transition: { duration: 0.2 } }}
                  transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{booking.chargerName}</span>
                        <Badge variant="volt" className="num">
                          {booking.durationHours} h
                        </Badge>
                      </div>

                      {booking.chargerLocation ? (
                        <p className="flex items-center gap-1 text-xs text-muted">
                          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{booking.chargerLocation}</span>
                        </p>
                      ) : null}

                      <p className="num text-[13px] text-ink">
                        {formatLocalDateTime(booking.startTime)} → {formatLocalDateTime(booking.endTime)}
                      </p>
                    </div>

                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => cancelMutation.mutate(booking.id)}
                      loading={isCancelling}
                      aria-label={`Anuluj rezerwację: ${booking.chargerName}, ${formatLocalDateTime(booking.startTime)}`}
                      className="self-start sm:self-center"
                    >
                      {isCancelling ? null : <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                      Anuluj
                    </Button>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </Card>
  );
}
