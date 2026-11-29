import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import * as energyApi from '../../api/energyApi';
import type { DailyEnergyMix } from '../../api/types';
import { renderWithProviders } from '../../test/renderWithProviders';
import { EnergyMixSection } from './EnergyMixSection';

vi.mock('../../api/energyApi');

const day = (date: string, clean: number, overrides: Partial<DailyEnergyMix> = {}): DailyEnergyMix => ({
  date,
  cleanEnergyPercentage: clean,
  availableIntervals: 48,
  expectedIntervals: 48,
  completenessStatus: 'COMPLETE',
  averageFuelShares: { wind: clean, gas: 100 - clean },
  ...overrides,
});

describe('EnergyMixSection', () => {
  it('shows all three days, highlights the cleanest and flags partial data', async () => {
    vi.mocked(energyApi.fetchEnergyMix).mockResolvedValue({
      cleanestDate: '2026-12-02',
      days: [
        day('2026-12-01', 52.4),
        day('2026-12-02', 71.8),
        day('2026-12-03', 44.9, { availableIntervals: 39, completenessStatus: 'PARTIAL' }),
      ],
    });
    renderWithProviders(<EnergyMixSection />);

    // Values appear in the day summaries and in the screen-reader data table.
    expect((await screen.findAllByText('71.8%')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('52.4%').length).toBeGreaterThan(0);
    expect(screen.getAllByText('44.9%').length).toBeGreaterThan(0);
    expect(screen.getByText('Najczystszy dzień')).toBeInTheDocument();
    expect(screen.getByText('Niepełne dane (39/48)')).toBeInTheDocument();
  });

  it('shows a readable error with a retry button when the API fails', async () => {
    vi.mocked(energyApi.fetchEnergyMix).mockRejectedValue(new Error('network'));
    renderWithProviders(<EnergyMixSection />);

    // useEnergyMix retries once (≈1 s back-off) before surfacing the error.
    expect(await screen.findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent(
      'Brak danych z Carbon Intensity API',
    );
    expect(screen.getByRole('button', { name: /Spróbuj ponownie/ })).toBeInTheDocument();
  });
});
