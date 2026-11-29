import { differenceInMinutes, parseISO, startOfDay } from 'date-fns';
import type { ChargerBookedSlot } from '../../api/types';
import { formatLocalTimeOnly, groupSlotsByLocalDay } from '../../utils/dateUtils';
import { Skeleton } from '../ui/Feedback';

interface ChargerTimelineProps {
  slots: ChargerBookedSlot[];
  isLoading: boolean;
}

function slotBarPosition(slot: ChargerBookedSlot): { leftPct: number; widthPct: number } {
  const start = parseISO(slot.startTime);
  const end = parseISO(slot.endTime);
  const dayStart = startOfDay(start);
  const startMin = Math.max(0, differenceInMinutes(start, dayStart));
  const endMin = Math.min(1440, Math.max(startMin + 15, differenceInMinutes(end, dayStart)));
  return {
    leftPct: (startMin / 1440) * 100,
    widthPct: Math.max(1.5, ((endMin - startMin) / 1440) * 100),
  };
}

const TICKS = ['00:00', '06:00', '12:00', '18:00', '24:00'];

export function ChargerTimeline({ slots, isLoading }: ChargerTimelineProps) {
  const grouped = groupSlotsByLocalDay(slots);

  if (isLoading) {
    return <Skeleton className="h-24 w-full" />;
  }

  if (grouped.length === 0) {
    return (
      <p className="rounded-panel border border-dashed border-line-strong px-4 py-5 text-center text-sm text-muted">
        Brak rezerwacji dla wybranej ładowarki. Wszystkie godziny są obecnie wolne.
      </p>
    );
  }

  return (
    <ul className="space-y-5">
      {grouped.map((group) => (
        <li key={group.dayKey}>
          <p className="mb-2 text-[13px] font-semibold capitalize text-ink">{group.heading}</p>

          <div
            className="relative h-8 w-full overflow-hidden rounded-control bg-surface-2"
            aria-hidden="true"
          >
            {[25, 50, 75].map((pct) => (
              <span
                key={pct}
                className="absolute top-0 h-full w-px bg-line-strong/40"
                style={{ left: `${pct}%` }}
              />
            ))}
            {group.slots.map((slot) => {
              const pos = slotBarPosition(slot);
              return (
                <div
                  key={`${slot.startTime}-${slot.endTime}`}
                  title={`${formatLocalTimeOnly(slot.startTime)} – ${formatLocalTimeOnly(slot.endTime)}`}
                  style={{ left: `${pos.leftPct}%`, width: `${pos.widthPct}%` }}
                  className="absolute top-1 h-6 rounded-[4px] bg-grid-fill"
                />
              );
            })}
          </div>

          <div className="num mt-1.5 flex justify-between text-[11px] text-muted" aria-hidden="true">
            {TICKS.map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </div>

          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Zajęte przedziały">
            {group.slots.map((slot) => (
              <li
                key={`badge-${slot.startTime}-${slot.endTime}`}
                className="num inline-flex items-center gap-2 rounded-control border border-grid/45 bg-grid/10 px-2 py-1 text-xs font-medium text-grid"
              >
                <span className="h-2 w-2 rounded-[2px] bg-grid-fill" aria-hidden="true" />
                {formatLocalTimeOnly(slot.startTime)} – {formatLocalTimeOnly(slot.endTime)}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
