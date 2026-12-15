import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useQueryClient } from '@tanstack/react-query';

import { HeaderBack } from '@/components/header-back';
import { Button, Card, ErrorNote, Screen, Txt } from '@/components/ui';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useProfile, useSetPin } from '@/lib/api';
import { success, warn } from '@/lib/haptics';
import { localStore } from '@/lib/local-store';
import { newPinProblem, PIN_MAX } from '@/lib/pin';
import { PIN_RESET_KEY, pinResetFlagKey } from '@/lib/pin-reset';
import { supabase } from '@/lib/supabase';

/**
 * Choose a PIN. Shown once to everyone without one (existing users included), after an
 * emailed "forgot my PIN" sign-in, or from History → Change PIN.
 */
export default function SetPin() {
  const t = useTheme();
  const qc = useQueryClient();
  const { mode } = useLocalSearchParams<{ mode?: 'change' | 'reset' }>();
  const profile = useProfile();
  const setPin = useSetPin();
  const [pin, setPinValue] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const confirmRef = useRef<ComponentRef<typeof TextInput>>(null);
  const changing = mode === 'change';

  const problem = pin.length > 0 ? newPinProblem(pin, confirm) : null;
  const ready = !newPinProblem(pin, confirm) && confirm === pin;

  const save = async () => {
    if (!ready) return;
    setError(null);
    try {
      await setPin.mutateAsync(pin);
      success();
      await localStore.remove(PIN_RESET_KEY);
      qc.setQueryData(pinResetFlagKey, false);
      if (changing && router.canGoBack()) router.back();
      else router.replace('/');
    } catch (e) {
      warn();
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const input = [styles.input, { backgroundColor: t.background, color: t.text, borderColor: t.border, fontFamily: Fonts.rounded }];
  const digitsOnly = (v: string) => v.replace(/\D/g, '').slice(0, PIN_MAX);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen
        options={
          changing
            ? { headerShown: true, title: 'Change PIN', headerLeft: () => <HeaderBack label="History" fallback="/history" /> }
            : { headerShown: false }
        }
      />
      <Screen>
        <Animated.View entering={FadeInUp.springify()} style={styles.hero}>
          <Txt style={styles.lock}>🔐</Txt>
          <Txt variant="title" style={{ textAlign: 'center' }}>
            {changing ? 'Choose a new PIN' : mode === 'reset' ? 'Choose a new PIN' : 'Choose your PIN'}
          </Txt>
          <Txt muted style={{ textAlign: 'center' }}>
            {changing
              ? 'Your new PIN works straight away on every device.'
              : 'From now on, sign in with your email and this PIN. No more waiting for emails.'}
          </Txt>
        </Animated.View>

        <Card style={{ gap: Spacing.three }}>
          <Txt variant="bodyBold">4 to 6 digits</Txt>
          <TextInput
            testID="new-pin"
            style={[input, styles.pin]}
            value={pin}
            onChangeText={(v) => setPinValue(digitsOnly(v))}
            placeholder="••••"
            placeholderTextColor={t.textSecondary}
            keyboardType="number-pad"
            secureTextEntry
            autoComplete="off"
            textContentType="oneTimeCode"
            autoFocus
            returnKeyType="next"
            onSubmitEditing={() => confirmRef.current?.focus()}
          />
          <Txt variant="bodyBold">Type it again</Txt>
          <TextInput
            ref={confirmRef}
            testID="confirm-pin"
            style={[input, styles.pin]}
            value={confirm}
            onChangeText={(v) => setConfirm(digitsOnly(v))}
            placeholder="••••"
            placeholderTextColor={t.textSecondary}
            keyboardType="number-pad"
            secureTextEntry
            autoComplete="off"
            textContentType="oneTimeCode"
            onSubmitEditing={save}
          />
          {problem && (
            <Txt variant="small" color={t.danger} testID="pin-problem">
              {problem}
            </Txt>
          )}
          <Button label="Save my PIN" icon="✅" onPress={save} loading={setPin.isPending} disabled={!ready} testID="save-pin" />
          <ErrorNote error={error} />
        </Card>

        {!changing && (
          <View style={{ alignItems: 'center', gap: Spacing.one }}>
            <Txt variant="small" muted>
              Signed in as {profile.data?.email ?? '…'}
            </Txt>
            <Button kind="ghost" label="Sign out" onPress={() => supabase.auth.signOut()} testID="pin-sign-out" />
          </View>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.five, marginBottom: Spacing.two },
  lock: { fontSize: 64, lineHeight: 76 },
  input: { borderWidth: 1.5, borderRadius: Radius.md, paddingHorizontal: Spacing.three, paddingVertical: 14, fontSize: 17 },
  pin: { fontSize: 28, letterSpacing: 10, textAlign: 'center', fontWeight: '800' },
});
