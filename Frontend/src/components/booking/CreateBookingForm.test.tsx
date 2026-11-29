import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../../api/apiClient';
import * as bookingApi from '../../api/bookingApi';
import type { Charger } from '../../api/types';
import { renderWithProviders } from '../../test/renderWithProviders';
import { CreateBookingForm } from './CreateBookingForm';

vi.mock('../../api/bookingApi');
vi.mock('../../utils/celebrate', () => ({ celebrateBooking: vi.fn() }));

const chargers: Charger[] = [
  { id: 'c-1', name: 'Hub-Alpha 150kW', location: 'London', connectorType: 'CCS2', powerKw: 150 },
];

function renderForm() {
  return renderWithProviders(
    <CreateBookingForm chargers={chargers} selectedChargerId="c-1" onSelectCharger={() => {}} prefilledWindow={null} />,
  );
}

describe('CreateBookingForm', () => {
  beforeEach(() => {
    vi.mocked(bookingApi.createBooking).mockReset();
  });

  it('blocks a booking in the past without calling the API', async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText('Data i godzina rozpoczęcia'), { target: { value: '2020-01-01T10:00' } });
    await userEvent.click(screen.getByRole('button', { name: 'Zarezerwuj termin' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Rezerwacja nie może zaczynać się w przeszłości.');
    expect(bookingApi.createBooking).not.toHaveBeenCalled();
  });

  it('sends the selected charger and an end time equal to start + duration', async () => {
    vi.mocked(bookingApi.createBooking).mockResolvedValue({
      id: 'b-1',
      chargerId: 'c-1',
      chargerName: 'Hub-Alpha 150kW',
      chargerLocation: 'London',
      userId: 'u',
      startTime: '',
      endTime: '',
      durationHours: 3,
      createdAt: '',
    });
    renderForm();
    await userEvent.selectOptions(screen.getByLabelText('Czas trwania (1–6 h)'), '3');
    await userEvent.click(screen.getByRole('button', { name: 'Zarezerwuj termin' }));

    await waitFor(() => expect(bookingApi.createBooking).toHaveBeenCalledTimes(1));
    const payload = vi.mocked(bookingApi.createBooking).mock.calls[0][0];
    expect(payload.chargerId).toBe('c-1');
    expect(new Date(payload.endTime).getTime() - new Date(payload.startTime).getTime()).toBe(3 * 60 * 60 * 1000);
  });

  it('explains a 409 conflict in plain language', async () => {
    vi.mocked(bookingApi.createBooking).mockRejectedValue(
      new ApiError(409, 'Booking Conflict', 'Charger already booked'),
    );
    renderForm();
    await userEvent.click(screen.getByRole('button', { name: 'Zarezerwuj termin' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Ten termin koliduje z inną rezerwacją na wybranej ładowarce. Wybierz inny przedział.',
    );
  });
});
