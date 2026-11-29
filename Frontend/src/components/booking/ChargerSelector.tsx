import { useRef, type KeyboardEvent } from 'react';
import { motion } from 'framer-motion';
import { MapPin } from 'lucide-react';
import type { Charger } from '../../api/types';

interface ChargerSelectorProps {
  chargers: Charger[];
  selectedChargerId: string | null;
  onSelectCharger: (chargerId: string) => void;
}

export function ChargerSelector({
  chargers,
  selectedChargerId,
  onSelectCharger,
}: ChargerSelectorProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!forward && !backward) {
      return;
    }
    event.preventDefault();
    const next = (index + (forward ? 1 : -1) + chargers.length) % chargers.length;
    onSelectCharger(chargers[next].id);
    refs.current[next]?.focus();
  };

  const activeIndex = Math.max(
    0,
    chargers.findIndex((c) => c.id === selectedChargerId),
  );

  return (
    <div role="radiogroup" aria-label="Wybór ładowarki" className="grid gap-3 sm:grid-cols-2">
      {chargers.map((charger, index) => {
        const isSelected = charger.id === selectedChargerId;
        return (
          <button
            key={charger.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={isSelected}
            tabIndex={index === activeIndex ? 0 : -1}
            onClick={() => onSelectCharger(charger.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`relative flex flex-col justify-between gap-3 rounded-panel border p-4 text-left transition-colors ${
              isSelected
                ? 'border-transparent bg-volt/10'
                : 'border-line-strong bg-surface hover:bg-surface-2'
            }`}
          >
            {isSelected ? (
              <motion.span
                layoutId="charger-selection"
                aria-hidden="true"
                transition={{ type: 'spring', stiffness: 520, damping: 40 }}
                className="pointer-events-none absolute inset-0 rounded-panel border-2 border-volt-ink"
              />
            ) : null}

            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-semibold text-ink">{charger.name}</span>
              <span className="num whitespace-nowrap text-sm font-semibold text-volt-ink">
                {charger.powerKw} kW
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-muted">
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{charger.location}</span>
              </span>
              <span className="shrink-0 font-medium">{charger.connectorType}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
