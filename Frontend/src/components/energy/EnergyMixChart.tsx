import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import type { DailyEnergyMix } from '../../api/types';
import { formatUtcDayLabel } from '../../utils/dateUtils';

interface ChartDatum {
  date: string;
  label: string;
  cleanEnergy: number;
  fossilAndOther: number;
  isCleanest: boolean;
  shares: Record<string, number>;
}

const FUEL_LABELS: Record<string, string> = {
  wind: 'Wiatr',
  solar: 'Słońce',
  nuclear: 'Atom',
  hydro: 'Woda',
  biomass: 'Biomasa',
  gas: 'Gaz',
  coal: 'Węgiel',
  imports: 'Import',
  other: 'Inne',
};

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
}

function EnergyChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const item = payload[0].payload;
  const topFuels = Object.entries(item.shares)
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  return (
    <div className="min-w-[210px] rounded-panel border border-line-strong bg-surface p-3.5 text-xs shadow-[0_10px_30px_-12px_rgb(0_0_0/0.45)]">
      <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-line pb-2">
        <span className="font-semibold text-ink">{item.label}</span>
        {item.isCleanest ? (
          <span className="rounded-control border border-volt-ink/40 bg-volt/15 px-1.5 py-0.5 text-[10px] font-bold text-volt-ink">
            Najczystszy
          </span>
        ) : null}
      </div>
      <div className="mb-2.5 flex items-baseline justify-between text-sm font-semibold text-volt-ink">
        <span>Czysta energia</span>
        <span className="num">{item.cleanEnergy.toFixed(1)}%</span>
      </div>
      <div className="space-y-1">
        {topFuels.map(([fuel, perc]) => (
          <div key={fuel} className="flex items-baseline justify-between text-muted">
            <span>{FUEL_LABELS[fuel] ?? fuel}</span>
            <span className="num text-ink">{perc.toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface EnergyMixChartProps {
  days: DailyEnergyMix[];
  cleanestDate: string | null;
}

export function EnergyMixChart({ days, cleanestDate }: EnergyMixChartProps) {
  const data: ChartDatum[] = days.map((day) => {
    const clean = Number(day.cleanEnergyPercentage.toFixed(1));
    const rest = Math.max(0, Number((100 - clean).toFixed(1)));
    return {
      date: day.date,
      label: formatUtcDayLabel(day.date),
      cleanEnergy: clean,
      fossilAndOther: day.completenessStatus === 'UNAVAILABLE' ? 0 : rest,
      isCleanest: day.date === cleanestDate,
      shares: day.averageFuelShares,
    };
  });

  const summary = data
    .map((d) => `${d.label}: ${d.cleanEnergy.toFixed(1)}% czystej energii${d.isCleanest ? ' (najczystszy dzień)' : ''}`)
    .join('; ');

  return (
    <div>
      <div
        className="h-56 w-full sm:h-64"
        role="img"
        aria-label={`Wykres słupkowy udziału czystej energii. ${summary}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }} barCategoryGap="32%">
            <XAxis
              dataKey="label"
              tick={{ className: 'fill-muted', fontSize: 13 }}
              axisLine={{ className: 'stroke-line-strong' }}
              tickLine={false}
              tickMargin={10}
            />
            <Tooltip
              content={<EnergyChartTooltip />}
              cursor={{ className: 'fill-volt/10' }}
              isAnimationActive={false}
            />
            <Bar dataKey="cleanEnergy" name="Czysta energia" stackId="mix" radius={[0, 0, 0, 0]}>
              {data.map((entry) => (
                <Cell
                  key={entry.date}
                  className={entry.isCleanest ? 'fill-volt-ink' : 'fill-volt-ink/70'}
                />
              ))}
            </Bar>
            <Bar
              dataKey="fossilAndOther"
              name="Pozostałe źródła"
              stackId="mix"
              className="fill-line"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <table className="sr-only">
        <caption>Udział czystej energii w kolejnych dniach</caption>
        <thead>
          <tr>
            <th scope="col">Dzień</th>
            <th scope="col">Czysta energia</th>
            <th scope="col">Pozostałe źródła</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <th scope="row">{d.label}</th>
              <td>{d.cleanEnergy.toFixed(1)}%</td>
              <td>{d.fossilAndOther.toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
