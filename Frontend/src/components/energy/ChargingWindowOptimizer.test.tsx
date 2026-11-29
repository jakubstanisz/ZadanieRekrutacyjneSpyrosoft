import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as energyApi from '../../api/energyApi';
import { renderWithProviders } from '../../test/renderWithProviders';
import { ChargingWindowOptimizer } from './ChargingWindowOptimizer';

vi.mock('../../api/energyApi');

const window3h = {
  startTime: '2026-12-02T01:00:00Z',
  endTime: '2026-12-02T04:00:00Z',
  cleanEnergyPercentage: 78.4,
  partialData: false,
};

describe('ChargingWindowOptimizer', () => {
  beforeEach(() => {
    vi.mocked(energyApi.fetchBestChargingWindow).mockReset().mockResolvedValue(window3h);
    vi.mocked(energyApi.fetchSmartChargingWindow).mockReset().mockResolvedValue(window3h);
  });

  it('shows the start, end and clean-energy share of the best window', async () => {
    renderWithProviders(<ChargingWindowOptimizer onApplyWindowToBooking={() => {}} />);

    expect(await screen.findByText('01:00')).toBeInTheDocument();
    expect(screen.getByText('04:00')).toBeInTheDocument();
    expect(screen.getByText('78.4%')).toBeInTheDocument();
    expect(energyApi.fetchBestChargingWindow).toHaveBeenCalledWith(3);
  });

  it('re-queries the API when the user picks another duration', async () => {
    renderWithProviders(<ChargingWindowOptimizer onApplyWindowToBooking={() => {}} />);
    await userEvent.click(screen.getByRole('button', { name: '5h' }));

    await waitFor(() => expect(energyApi.fetchBestChargingWindow).toHaveBeenCalledWith(5));
  });

  it('passes the window and duration to the booking flow', async () => {
    const onApply = vi.fn();
    renderWithProviders(<ChargingWindowOptimizer onApplyWindowToBooking={onApply} />);
    await userEvent.click(await screen.findByRole('button', { name: /Zarezerwuj to okno/ }));

    expect(onApply).toHaveBeenCalledWith('2026-12-02T01:00:00Z', 3);
  });

  it('derives the charging time from the trip in Smart Departure mode', async () => {
    renderWithProviders(<ChargingWindowOptimizer onApplyWindowToBooking={() => {}} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Zaplanuj pod wyjazd' }));

    // Defaults: 150 km × 15 kWh/100 km = 22.5 kWh at 11 kW -> 3 h
    expect(screen.getByText('22,5 kWh')).toBeInTheDocument();
    expect(screen.getByText('3 h ładowania')).toBeInTheDocument();
    await waitFor(() =>
      expect(energyApi.fetchSmartChargingWindow).toHaveBeenCalledWith(3, expect.stringMatching(/T07:00:00\.000Z$/)),
    );
    expect(await screen.findByText('Twoje korzyści ekologiczne')).toBeInTheDocument();
  });

  it('blocks trips that need more than 6 hours of charging', async () => {
    renderWithProviders(<ChargingWindowOptimizer onApplyWindowToBooking={() => {}} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Zaplanuj pod wyjazd' }));
    fireEvent.change(screen.getByLabelText('Dystans do przejechania (km)'), { target: { value: '400' } });
    fireEvent.change(screen.getByLabelText('Zużycie auta (kWh/100 km)'), { target: { value: '18' } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Wymagane 7 h ładowania przekracza limit 6 h');
  });
});
