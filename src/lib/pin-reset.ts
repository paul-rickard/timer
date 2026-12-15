import { useQuery } from '@tanstack/react-query';

import { localStore } from './local-store';

/** Set before emailing a "forgot my PIN" link; after that sign-in we ask for a new PIN. */
export const PIN_RESET_KEY = 'timer.choose-new-pin';
export const pinResetFlagKey = ['pin-reset-flag'] as const;

export function usePinResetFlag() {
  return useQuery({
    queryKey: pinResetFlagKey,
    queryFn: async () => (await localStore.get(PIN_RESET_KEY)) === '1',
    staleTime: Infinity,
  });
}
