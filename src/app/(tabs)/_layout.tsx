import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import { Text } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { useProfile } from '@/lib/api';

const icon = (emoji: string) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.5 }}>{emoji}</Text>;
  };

export default function TabsLayout() {
  const t = useTheme();
  const profile = useProfile();
  const isAdmin = profile.data?.is_admin ?? false;

  // First sign-in: pick a role before anything else.
  if (profile.data && !profile.data.role_id) return <Redirect href="/choose-role" />;

  return (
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
      <Tabs.Screen name="team" options={{ title: 'Team', tabBarIcon: icon('👥'), href: isAdmin ? undefined : null }} />
    </Tabs>
  );
}
