import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ErrorNote, Loading, Screen, Txt } from '@/components/ui';
import { roleEmoji } from '@/constants/roles';
import { Radius, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAllTaskTypes, useProfile, useRoles, useSetRole } from '@/lib/api';
import { notify } from '@/lib/confirm';
import { success, tap } from '@/lib/haptics';

export default function ChooseRole() {
  const t = useTheme();
  const { change } = useLocalSearchParams<{ change?: string }>();
  const roles = useRoles();
  const tasks = useAllTaskTypes();
  const profile = useProfile();
  const setRole = useSetRole();

  if (roles.isLoading || tasks.isLoading || profile.isLoading) return <Loading />;

  const current = profile.data?.role_id;
  const pick = async (roleId: string) => {
    tap();
    try {
      await setRole.mutateAsync(roleId);
      success();
      if (change && router.canGoBack()) router.back();
      else router.replace('/');
    } catch (e) {
      notify('Couldn’t save your role', e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen>
      <View style={styles.hero}>
        <Txt style={styles.wave}>{change ? '🔄' : '👋'}</Txt>
        <Txt variant="title">{change ? 'Change your role' : 'What’s your role?'}</Txt>
        <Txt muted>
          {change
            ? 'Your task list will switch to match. Time you’ve already logged stays as it is.'
            : 'We’ll show the tasks that match your job. You can change this later in History.'}
        </Txt>
      </View>
      <ErrorNote error={roles.error ?? tasks.error} />
      {(roles.data ?? []).map((role, i) => {
        const roleTasks = (tasks.data ?? []).filter((x) => x.role_id === role.id && x.active);
        const selected = role.id === current;
        return (
          <Animated.View key={role.id} entering={FadeInDown.delay(Math.min(i, 12) * 35)}>
            <Pressable
              testID={`role-${role.name}`}
              disabled={setRole.isPending}
              onPress={() => pick(role.id)}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: selected ? t.backgroundSelected : t.backgroundElement,
                  borderColor: selected ? t.primary : t.border,
                  transform: [{ scale: pressed ? 0.98 : 1 }],
                },
              ]}>
              <View style={[styles.bubble, { backgroundColor: withAlpha(t.primary, 0.12) }]}>
                <Txt style={styles.emoji}>{roleEmoji(role.name)}</Txt>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt variant="bodyBold">{role.name}</Txt>
                <Txt variant="small" muted numberOfLines={1}>
                  {roleTasks.length} tasks · {roleTasks.slice(0, 8).map((x) => x.emoji).join(' ')}
                </Txt>
              </View>
              {selected && (
                <Txt variant="bodyBold" color={t.primary}>
                  ✓
                </Txt>
              )}
            </Pressable>
          </Animated.View>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { gap: Spacing.two, marginTop: Spacing.three, marginBottom: Spacing.two },
  wave: { fontSize: 48, lineHeight: 58 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: Radius.md,
    borderWidth: 2,
  },
  bubble: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 24, lineHeight: 30 },
});
