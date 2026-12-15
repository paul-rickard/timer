import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { isSupabaseConfigured } from '@/lib/supabase';
import { AuthProvider, useAuth } from '@/providers/auth';
import { HeaderBack } from '@/components/header-back';
import SetupNeeded from '@/components/setup-needed';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Refetch when the app returns to the foreground (native).
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => focusManager.setFocused(s === 'active'));
}

function RootStack() {
  const { session, loading } = useAuth();
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      background: Colors[scheme].background,
      card: Colors[scheme].backgroundElement,
      text: Colors[scheme].text,
      primary: Colors[scheme].primary,
      border: Colors[scheme].border,
    },
  };

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync().catch(() => {});
  }, [loading]);

  if (loading) return null;

  return (
    <ThemeProvider value={theme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="entry/[id]"
            options={{ presentation: 'modal', headerShown: true, title: 'Time entry' }}
          />
          <Stack.Screen name="choose-role" options={{ headerShown: true, title: 'Your role' }} />
          <Stack.Screen name="set-pin" options={{ headerShown: false, title: 'Your PIN' }} />
          <Stack.Screen
            name="feedback"
            options={{
              presentation: 'modal',
              headerShown: true,
              title: 'Feedback',
              headerLeft: () => <HeaderBack label="History" fallback="/history" />,
            }}
          />
          <Stack.Screen
            name="feedback-inbox"
            options={{
              headerShown: true,
              title: 'Feedback inbox',
              headerLeft: () => <HeaderBack label="Team" fallback="/team" />,
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  const [queryClient] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } } }),
  );

  if (!isSupabaseConfigured) return <SetupNeeded />;

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RootStack />
      </AuthProvider>
    </QueryClientProvider>
  );
}
