import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Fonts, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { tap } from '@/lib/haptics';

type Variant = 'title' | 'heading' | 'body' | 'bodyBold' | 'small' | 'caption' | 'clock';

const variants: Record<Variant, TextStyle> = {
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  heading: { fontSize: 20, fontWeight: '800' },
  body: { fontSize: 16, fontWeight: '500' },
  bodyBold: { fontSize: 16, fontWeight: '700' },
  small: { fontSize: 14, fontWeight: '600' },
  caption: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8 },
  clock: { fontSize: 44, fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -1 },
};

export function Txt({
  variant = 'body',
  muted,
  color,
  style,
  ...props
}: TextProps & { variant?: Variant; muted?: boolean; color?: string }) {
  const t = useTheme();
  return (
    <Text
      {...props}
      style={[
        { color: color ?? (muted ? t.textSecondary : t.text), fontFamily: Fonts.rounded },
        variants[variant],
        style,
      ]}
    />
  );
}

export function Screen({
  children,
  scroll = true,
  footer,
}: {
  children: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
}) {
  const t = useTheme();
  const inner = <View style={styles.content}>{children}</View>;
  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: t.background }]}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
      {footer}
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: t.backgroundElement, borderColor: t.border }, style]}>{children}</View>
  );
}

export function Button({
  label,
  onPress,
  kind = 'primary',
  disabled,
  loading,
  icon,
  style,
  testID,
}: {
  label: string;
  onPress: () => void;
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  icon?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const t = useTheme();
  const bg = { primary: t.primary, secondary: t.backgroundSelected, danger: t.danger, ghost: 'transparent' }[kind];
  const fg = kind === 'primary' || kind === 'danger' ? t.primaryText : kind === 'ghost' ? t.textSecondary : t.text;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.45 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <Txt variant="bodyBold" color={fg}>
          {icon ? `${icon}  ` : ''}
          {label}
        </Txt>
      )}
    </Pressable>
  );
}

export function Loading() {
  const t = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: t.background }]}>
      <ActivityIndicator size="large" color={t.primary} />
    </View>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  const t = useTheme();
  if (!error) return null;
  const message = error instanceof Error ? error.message : String(error);
  return (
    <Txt variant="small" color={t.danger} style={{ marginVertical: Spacing.two }}>
      ⚠️ {message}
    </Txt>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', paddingBottom: 140 },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  card: { borderRadius: Radius.lg, padding: Spacing.three, borderWidth: 1 },
  button: {
    minHeight: 52,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.four,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
