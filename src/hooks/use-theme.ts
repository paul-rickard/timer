import { createContext, useContext, useSyncExternalStore } from 'react';

import { Colors, type ThemeColors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';

export type Theme = ThemeColors & { scheme: 'light' | 'dark'; spooky: boolean };

/** Wrap a screen in <SpookyContext value={true}> to haunt everything inside it. */
export const SpookyContext = createContext(false);

export function useTheme(): Theme {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const spooky = useContext(SpookyContext);
  if (spooky) return { ...Colors.spooky, scheme: 'dark', spooky: true };
  return { ...Colors[scheme], scheme, spooky: false };
}

// The tab bar sits outside the Today screen, so it follows a tiny global flag
// that Today sets while it's showing a past day.
let tabBarSpooky = false;
const listeners = new Set<() => void>();

export function setTabBarSpooky(value: boolean) {
  if (value === tabBarSpooky) return;
  tabBarSpooky = value;
  listeners.forEach((l) => l());
}

export function useTabBarSpooky() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => tabBarSpooky,
    () => false,
  );
}
