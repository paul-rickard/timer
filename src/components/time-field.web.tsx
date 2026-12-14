import { Fonts, Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Web: native browser time input. */
export function TimeField({ value, onChange, testID }: { value: string; onChange: (v: string) => void; testID?: string }) {
  const t = useTheme();
  return (
    <input
      data-testid={testID}
      type="time"
      value={value}
      onChange={(e) => e.target.value && onChange(e.target.value)}
      style={{
        alignSelf: 'flex-start',
        fontSize: 20,
        fontWeight: 800,
        fontFamily: Fonts.rounded,
        padding: '8px 14px',
        borderRadius: Radius.sm,
        border: `1.5px solid ${t.border}`,
        background: t.backgroundSelected,
        color: t.text,
        colorScheme: t.scheme,
      }}
    />
  );
}
