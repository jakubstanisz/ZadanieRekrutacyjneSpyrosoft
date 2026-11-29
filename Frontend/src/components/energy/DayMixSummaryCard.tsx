import { Award } from 'lucide-react';
import type { DailyEnergyMix } from '../../api/types';
import { formatUtcDayLabel } from '../../utils/dateUtils';
import { Badge } from '../ui/Badge';

interface DayMixSummaryCardProps {
  day: DailyEnergyMix;
  isCleanest: boolean;
}

const CLEAN_FUELS: Array<{ key: string; label: string }> = [
  { key: 'wind', label: 'Wiatr' },
  { key: 'nuclear', label: 'Atom' },
  { key: 'solar', label: 'Słońce' },
  { key: 'biomass', label: 'Biomasa' },
  { key: 'hydro', label: 'Woda' },
];

export function DayMixSummaryCard({ day, isCleanest }: DayMixSummaryCardProps) {
  const isUnavailable = day.completenessStatus === 'UNAVAILABLE';
  const isPartial = day.completenessStatus === 'PARTIAL';
  const clean = Math.min(100, Math.max(0, day.cleanEnergyPercentage));

  return (
    <li className={`flex flex-col gap-4 p-5 ${isCleanest ? 'bg-volt/10' : 'bg-surface'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-ink">{formatUtcDayLabel(day.date)}</h3>
        <div className="flex flex-wrap items-center gap-1.5">
          {isCleanest ? (
            <Badge variant="volt">
              <Award className="h-3 w-3" aria-hidden="true" />
              Najczystszy dzień
            </Badge>
          ) : null}
          {isPartial ? (
            <Badge variant="grid">
              Niepełne dane ({day.availableIntervals}/{day.expectedIntervals})
            </Badge>
          ) : null}
          {isUnavailable ? <Badge variant="danger">Brak danych</Badge> : null}
        </div>
      </div>

      <div>
        <p className={`display num text-4xl font-bold leading-none ${isCleanest ? 'text-volt-ink' : 'text-ink'}`}>
          {isUnavailable ? '—' : `${day.cleanEnergyPercentage.toFixed(1)}%`}
        </p>
        <p className="mt-1.5 text-[13px] text-muted">czystej energii</p>
      </div>

      {!isUnavailable ? (
        <>
          <div
            className="flex h-1.5 overflow-hidden rounded-control bg-line"
            role="img"
            aria-label={`Czysta energia ${clean.toFixed(1)}% dnia`}
          >
            <div className="h-full bg-volt-ink" style={{ width: `${clean}%` }} />
          </div>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
            {CLEAN_FUELS.map(({ key, label }) => (
              <div key={key} className="flex items-baseline justify-between gap-2">
                <dt className="text-muted">{label}</dt>
                <dd className="num font-medium text-ink">{(day.averageFuelShares[key] ?? 0).toFixed(1)}%</dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-muted">Gaz</dt>
              <dd className="num font-medium text-grid">{(day.averageFuelShares.gas ?? 0).toFixed(1)}%</dd>
            </div>
          </dl>
        </>
      ) : null}
    </li>
  );
}
