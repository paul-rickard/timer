import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { Card, Screen, Txt } from './ui';

export default function SetupNeeded() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);
  return (
    <Screen>
      <Txt variant="title">Almost there 🛠️</Txt>
      <Card>
        <Txt>
          Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (copy .env.example to .env), then restart the
          dev server. See README.md.
        </Txt>
      </Card>
    </Screen>
  );
}
