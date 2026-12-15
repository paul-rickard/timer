import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Txt } from './ui';

/**
 * A back button that always works: goes back if there's history, otherwise to `fallback`
 * (e.g. after a refresh on web, or opening the page from a link).
 */
export function HeaderBack({ label, fallback }: { label: string; fallback: Href }) {
  const t = useTheme();
  return (
    <Pressable
      testID="header-back"
      accessibilityRole="button"
      accessibilityLabel={`Back to ${label}`}
      hitSlop={12}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
      style={({ pressed }) => [styles.button, { opacity: pressed ? 0.6 : 1 }]}>
      <Txt variant="bodyBold" color={t.primary}>
        ‹ {label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { paddingHorizontal: Spacing.two, paddingVertical: Spacing.one },
});
