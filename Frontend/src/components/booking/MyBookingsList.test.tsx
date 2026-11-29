import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as bookingApi from '../../api/bookingApi';
import type { Booking } from '../../api/types';
import { renderWithProviders } from '../../test/renderWithProviders';
import { MyBookingsList } from './MyBookingsList';

vi.mock('../../api/bookingApi');

const booking: Booking = {
  id: 'b-42',
  chargerId: 'c-1',
  chargerName: 'Hub-Alpha 150kW',
  chargerLocation: 'London',
  userId: 'u-1',
  startTime: '2026-12-01T06:00:00Z',
  endTime: '2026-12-01T09:00:00Z',
  durationHours: 3,
  createdAt: '2026-11-30T10:00:00Z',
};

describe('MyBookingsList', () => {
  beforeEach(() => {
    vi.mocked(bookingApi.fetchMyBookings).mockReset();
    vi.mocked(bookingApi.cancelBooking).mockReset().mockResolvedValue(undefined);
  });

  it('disables CSV export when there are no bookings', async () => {
    vi.mocked(bookingApi.fetchMyBookings).mockResolvedValue([]);
    renderWithProviders(<MyBookingsList />);

    expect(await screen.findByText(/Nie masz jeszcze żadnych rezerwacji/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Eksportuj do CSV/ })).toBeDisabled();
  });

  it('lists bookings and cancels the chosen one', async () => {
    vi.mocked(bookingApi.fetchMyBookings).mockResolvedValue([booking]);
    renderWithProviders(<MyBookingsList />);

    expect(await screen.findByText('Hub-Alpha 150kW')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Eksportuj do CSV/ })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: /Anuluj rezerwację: Hub-Alpha 150kW/ }));
    await waitFor(() => expect(bookingApi.cancelBooking).toHaveBeenCalledWith('b-42'));
  });
});
