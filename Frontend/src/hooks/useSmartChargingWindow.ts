import { useQuery } from '@tanstack/react-query';
import { fetchSmartChargingWindow } from '../api/energyApi';

/** Cleanest window of `hours` hours ending no later than `deadlineIso`. Disabled until inputs are valid. */
export function useSmartChargingWindow(hours: number | null, deadlineIso: string | null) {
  return useQuery({
    queryKey: ['charging-window-smart', hours, deadlineIso],
    queryFn: () => fetchSmartChargingWindow(hours as number, deadlineIso as string),
    enabled: hours !== null && deadlineIso !== null,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}
