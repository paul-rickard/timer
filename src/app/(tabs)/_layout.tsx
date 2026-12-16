import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import { Text } from 'react-native';

import { TimerGuardian } from '@/components/timer-guardian';
import { Colors } from '@/constants/theme';
import { useTabBarSpooky, useTheme } from '@/hooks/use-theme';
import { useHasPin, useHasReports, useProfile } from '@/lib/api';
import { usePinResetFlag } from '@/lib/pin-reset';

const icon = (emoji: string) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>{emoji}</Text>;
  };

export default function TabsLayout() {
  const base = useTheme();
  // The tab bar haunts along with the Today screen when it shows a past day.
  const t = useTabBarSpooky() ? Colors.spooky : base;
  const profile = useProfile();
  const isAdmin = profile.data?.is_admin ?? false;
  // Admins see everyone; supervisors see the people who report to them (directly or further down).
  const hasReports = useHasReports().data ?? false;
  const showTeam = isAdmin || hasReports;

  const hasPin = useHasPin();
  const pinReset = usePinResetFlag();

  // First sign-in: pick a role before anything else.
  if (profile.data && !profile.data.role_id) return <Redirect href="/choose-role" />;
  // Everyone needs a PIN (existing users get asked once); and a new one after "forgot my PIN".
  if (hasPin.data === false) return <Redirect href="/set-pin" />;
  if (pinReset.data) return <Redirect href={{ pathname: '/set-pin', params: { mode: 'reset' } }} />;

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: t.primary,
          tabBarInactiveTintColor: t.textSecondary,
          tabBarStyle: { backgroundColor: t.backgroundElement, borderTopColor: t.border },
          tabBarLabelStyle: { fontWeight: '700' },
        }}>
        <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: icon('⏱️') }} />
        <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: icon('🗂️') }} />
        <Tabs.Screen name="projects" options={{ title: 'Projects', tabBarIcon: icon('🏷️') }} />
        <Tabs.Screen
          name="team"
          options={{ title: isAdmin ? 'Team' : 'My team', tabBarIcon: icon('👥'), href: showTeam ? undefined : null }}
        />
      </Tabs>
      {/* Heartbeat, midnight stop and "welcome back" prompt for the running timer. */}
      <TimerGuardian />
    </>
  );
}
