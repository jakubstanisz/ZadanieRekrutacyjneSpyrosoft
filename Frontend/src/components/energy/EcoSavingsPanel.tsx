import { useEffect, type ReactNode } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'framer-motion';
import { Leaf, Wallet } from 'lucide-react';
import {
  CLEAN_CO2_G_PER_KWH,
  CLEAN_TARIFF_PLN_PER_KWH,
  GRID_CO2_G_PER_KWH,
  PEAK_TARIFF_PLN_PER_KWH,
  ecoSavings,
} from '../../utils/smartDeparture';

const EASE = [0.22, 1, 0.36, 1] as const;

const plFormat = (value: number, digits: number) =>
  value.toLocaleString('pl-PL', { minimumFractionDigits: digits, maximumFractionDigits: digits });

function AnimatedNumber({ value, digits }: { value: number; digits: number }) {
  const reduceMotion = useReducedMotion();
  const motionValue = useMotionValue(reduceMotion ? value : 0);
  const text = useTransform(motionValue, (v) => plFormat(v, digits));

  useEffect(() => {
    if (reduceMotion) {
      motionValue.set(value);
      return;
    }
    const controls = animate(motionValue, value, { duration: 0.9, ease: EASE });
    return () => controls.stop();
  }, [value, reduceMotion, motionValue]);

  return <motion.span aria-hidden="true">{text}</motion.span>;
}

interface TileProps {
  icon: ReactNode;
  label: string;
  value: number;
  digits: number;
  unit: string;
  spokenValue: string;
  index: number;
}

function Tile({ icon, label, value, digits, unit, spokenValue, index }: TileProps) {
  return (
    <motion.li
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.08 * index, ease: EASE }}
      className="rounded-panel border border-line bg-surface-2 p-5"
    >
      <p className="flex items-center gap-2 text-[13px] font-medium text-muted">
        <span className="text-volt-ink" aria-hidden="true">
          {icon}
        </span>
        {label}
      </p>
      <p className="display mt-3 flex items-baseline gap-2 text-4xl font-bold leading-none text-ink sm:text-5xl">
        <span aria-hidden="true">~</span>
        <span className="num">
          <AnimatedNumber value={value} digits={digits} />
        </span>
        <span className="text-lg font-semibold text-volt-ink">{unit}</span>
      </p>
      <span className="sr-only">około {spokenValue}</span>
    </motion.li>
  );
}

interface EcoSavingsPanelProps {
  energyKwh: number;
  cleanEnergyPercentage: number;
}

export function EcoSavingsPanel({ energyKwh, cleanEnergyPercentage }: EcoSavingsPanelProps) {
  const { co2Grams, savedPln } = ecoSavings(energyKwh, cleanEnergyPercentage);
  const co2Kg = co2Grams / 1000;

  return (
    <section aria-labelledby="eco-savings-heading" className="mt-8 border-t border-line pt-6">
      <h3 id="eco-savings-heading" className="display text-lg font-semibold text-ink">
        Twoje korzyści ekologiczne
      </h3>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        <Tile
          index={0}
          icon={<Leaf className="h-4 w-4" />}
          label="Mniej CO₂ w atmosferze"
          value={co2Kg}
          digits={1}
          unit="kg CO₂"
          spokenValue={`${plFormat(co2Kg, 1)} kilograma CO₂ mniej`}
        />
        <Tile
          index={1}
          icon={<Wallet className="h-4 w-4" />}
          label="Oszczędność na rachunku"
          value={savedPln}
          digits={2}
          unit="zł"
          spokenValue={`${plFormat(savedPln, 2)} złotych oszczędności`}
        />
      </ul>
      <p className="mt-4 max-w-[75ch] text-xs leading-relaxed text-muted">
        Szacunek, nie pomiar. Dla {plFormat(energyKwh, 1)} kWh energii, przy {plFormat(cleanEnergyPercentage, 1)}%
        czystej energii w oknie. Założenia: {GRID_CO2_G_PER_KWH} g CO₂/kWh z sieci vs {CLEAN_CO2_G_PER_KWH} g z czystych
        źródeł oraz taryfa dynamiczna {plFormat(PEAK_TARIFF_PLN_PER_KWH, 2)} zł/kWh w szczycie vs{' '}
        {plFormat(CLEAN_TARIFF_PLN_PER_KWH, 2)} zł/kWh przy czystej energii; różnica skalowana udziałem czystej energii
        w oknie.
      </p>
    </section>
  );
}
