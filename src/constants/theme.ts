import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#1E1B3A',
    textSecondary: '#6B6890',
    background: '#FFF8F0',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#F1ECFF',
    border: '#ECE6F7',
    primary: '#6C5CE7',
    primaryText: '#FFFFFF',
    success: '#00B894',
    danger: '#E84393',
    warning: '#E17055',
  },
  dark: {
    text: '#F5F3FF',
    textSecondary: '#A9A5C9',
    background: '#14122B',
    backgroundElement: '#1F1C3D',
    backgroundSelected: '#2C2856',
    border: '#2E2A55',
    primary: '#8E7CFF',
    primaryText: '#FFFFFF',
    success: '#2BD9A8',
    danger: '#FF6FB1',
    warning: '#FF9F7F',
  },
  /** Used while looking at a past day: haunted purple with pumpkin accents. */
  spooky: {
    text: '#F4EAFF',
    textSecondary: '#B9A3DB',
    background: '#110A1C',
    backgroundElement: '#1D1230',
    backgroundSelected: '#2D1B47',
    border: '#3B2560',
    primary: '#FF7A1A',
    primaryText: '#1A0F00',
    success: '#8CF25C',
    danger: '#FF4D6D',
    warning: '#FFB347',
  },
} as const;

export type ThemeColors = { [K in keyof typeof Colors.light]: string };

export const Fonts = Platform.select({
  ios: { rounded: 'ui-rounded', mono: 'ui-monospace' },
  web: { rounded: 'var(--font-rounded)', mono: 'var(--font-mono)' },
  default: { rounded: 'normal', mono: 'monospace' },
});

export const Spacing = { half: 2, one: 4, two: 8, three: 16, four: 24, five: 32, six: 64 } as const;
export const Radius = { sm: 12, md: 20, lg: 28, pill: 999 } as const;
export const MaxContentWidth = 640;

/** Pick black or white text for a coloured background. */
export function readableOn(hex: string): string {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#1E1B3A' : '#FFFFFF';
}

/** Hex colour with alpha, e.g. withAlpha('#6C5CE7', 0.2). */
export function withAlpha(hex: string, alpha: number): string {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex.slice(0, 7)}${a}`;
}
