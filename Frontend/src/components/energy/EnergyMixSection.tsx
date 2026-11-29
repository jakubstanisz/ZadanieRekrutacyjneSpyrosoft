import { RefreshCw, Leaf } from 'lucide-react';
import { ApiError } from '../../api/apiClient';
import { useEnergyMix } from '../../hooks/useEnergyMix';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { ErrorAlert, Skeleton } from '../ui/Feedback';
import { DayMixSummaryCard } from './DayMixSummaryCard';
import { EnergyMixChart } from './EnergyMixChart';

export function EnergyMixSection() {
  const { data, isPending, isError, error, refetch, isFetching } = useEnergyMix(3);

  const errorMessage =
    error instanceof ApiError
      ? error.detail
      : 'Nie udało się pobrać danych o miksie energetycznym Wielkiej Brytanii.';

  return (
    <Card labelledBy="mix-heading">
      <CardHeader
        id="mix-heading"
        icon={<Leaf className="h-5 w-5" />}
        title="Miks energetyczny Wielkiej Brytanii"
        subtitle="Średni udział czystej energii (wiatr, słońce, atom, biomasa, woda) w ciągu najbliższych 3 dni."
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} aria-hidden="true" />
            Odśwież
          </Button>
        }
      />

      {isPending ? (
        <div className="space-y-5">
          <Skeleton className="h-60 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : isError ? (
        <ErrorAlert
          title="Brak danych z Carbon Intensity API"
          message={errorMessage}
          onRetry={() => void refetch()}
        />
      ) : data ? (
        <div className="space-y-6">
          <EnergyMixChart days={data.days} cleanestDate={data.cleanestDate} />
          <ul className="grid divide-y divide-line overflow-hidden rounded-panel border border-line md:grid-cols-3 md:divide-x md:divide-y-0">
            {data.days.map((day) => (
              <DayMixSummaryCard
                key={day.date}
                day={day}
                isCleanest={data.cleanestDate === day.date}
              />
            ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}
