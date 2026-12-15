import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { Button, Card, ErrorNote, Screen, Txt } from '@/components/ui';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { success, warn } from '@/lib/haptics';
import { localStore } from '@/lib/local-store';
import { isPinFormat, pinResultMessage, PIN_MAX } from '@/lib/pin';
import { signInWithPin } from '@/lib/pin-auth';
import { PIN_RESET_KEY } from '@/lib/pin-reset';
import { supabase } from '@/lib/supabase';

const LAST_EMAIL_KEY = 'timer.last-email';

type Step = 'pin' | 'email' | 'sent';

/**
 * Email + PIN for everyday sign-in. First time (or forgot the PIN)? We email a sign-in
 * link once, then ask them to choose a PIN.
 */
export default function SignIn() {
  const t = useTheme();
  const [email, setEmail] = useState('');
  const [pin, setPin] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<Step>('pin');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pinRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Remember the last email on this device.
  useEffect(() => {
    void localStore.get(LAST_EMAIL_KEY).then((v) => {
      if (v) setEmail((cur) => cur || v);
    });
  }, []);

  const cleanEmail = email.trim().toLowerCase();
  const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail);

  const pinSignIn = async () => {
    if (!emailOk || !isPinFormat(pin) || busy) return;
    setBusy(true);
    setError(null);
    const result = await signInWithPin(cleanEmail, pin);
    setBusy(false);
    if (result.status === 'ok') {
      success();
      void localStore.set(LAST_EMAIL_KEY, cleanEmail);
    } else {
      warn();
      setPin('');
      setError(pinResultMessage(result));
    }
  };

  /** First time, or forgot the PIN: one email, then choose a (new) PIN. */
  const sendLink = async () => {
    if (!emailOk || busy) return;
    setBusy(true);
    setError(null);
    await localStore.set(PIN_RESET_KEY, '1');
    void localStore.set(LAST_EMAIL_KEY, cleanEmail);
    const { error } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      // Web: the emailed link brings you straight back here, signed in.
      options: Platform.OS === 'web' ? { emailRedirectTo: window.location.origin } : undefined,
    });
    setBusy(false);
    if (error) {
      warn();
      await localStore.remove(PIN_RESET_KEY);
      setError(
        /rate|too many|seconds/i.test(error.message)
          ? 'Too many sign-in emails were sent recently. Please try again in a little while.'
          : error.message,
      );
    } else {
      setStep('sent');
    }
  };

  const verifyCode = async () => {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: cleanEmail, token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) {
      warn();
      setError(error.message);
    } else {
      success();
    }
  };

  const input = [styles.input, { backgroundColor: t.background, color: t.text, borderColor: t.border, fontFamily: Fonts.rounded }];

  const emailField = (
    <>
      <Txt variant="bodyBold">Your work email</Txt>
      <TextInput
        testID="email-input"
        style={input}
        value={email}
        onChangeText={setEmail}
        placeholder="you@company.com"
        placeholderTextColor={t.textSecondary}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType={step === 'pin' ? 'next' : 'send'}
        onSubmitEditing={() => (step === 'pin' ? pinRef.current?.focus() : sendLink())}
      />
    </>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Animated.View entering={FadeInUp.springify()} style={styles.hero}>
          <Txt style={styles.logo}>⏱️</Txt>
          <Txt variant="title">Timer</Txt>
          <Txt muted style={{ textAlign: 'center' }}>
            Track your day in a tap. It saves itself ✨
          </Txt>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).springify()}>
          <Card style={{ gap: Spacing.three }}>
            {step === 'pin' && (
              <>
                {emailField}
                <Txt variant="bodyBold">Your PIN</Txt>
                <TextInput
                  ref={pinRef}
                  testID="pin-input"
                  style={[input, styles.code]}
                  value={pin}
                  onChangeText={(v) => setPin(v.replace(/\D/g, '').slice(0, PIN_MAX))}
                  placeholder="••••"
                  placeholderTextColor={t.textSecondary}
                  keyboardType="number-pad"
                  secureTextEntry
                  autoComplete="off"
                  onSubmitEditing={pinSignIn}
                  returnKeyType="go"
                />
                <Button
                  label="Sign in"
                  icon="🚀"
                  onPress={pinSignIn}
                  loading={busy}
                  disabled={!emailOk || !isPinFormat(pin)}
                  testID="pin-sign-in"
                />
                <View style={[styles.divider, { borderColor: t.border }]} />
                <Txt variant="small" muted style={{ textAlign: 'center' }}>
                  First time here, or forgot your PIN?
                </Txt>
                <Button
                  kind="secondary"
                  label="Email me a sign-in link"
                  icon="📧"
                  onPress={() => {
                    setError(null);
                    setStep('email');
                  }}
                  testID="use-email"
                />
              </>
            )}

            {step === 'email' && (
              <>
                {emailField}
                <Txt variant="small" muted>
                  We’ll email you a one-time sign-in link. After that you’ll choose a PIN, so you won’t need
                  email again.
                </Txt>
                <Button label="Email me a link" icon="📧" onPress={sendLink} loading={busy} disabled={!emailOk} testID="send-code" />
                <Button kind="ghost" label="Back to PIN sign-in" onPress={() => setStep('pin')} testID="back-to-pin" />
              </>
            )}

            {step === 'sent' && (
              <>
                <Txt variant="bodyBold">Check your email ({cleanEmail}) 📬</Txt>
                <Txt muted>
                  Tap the sign-in link in the email{Platform.OS === 'web' ? ' and this page will sign you in' : ''}, or
                  enter the 6-digit code if the email has one. Then you’ll choose your PIN.
                </Txt>
                <TextInput
                  testID="code-input"
                  style={[input, styles.code]}
                  value={code}
                  onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 10))}
                  placeholder="123456"
                  placeholderTextColor={t.textSecondary}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  onSubmitEditing={verifyCode}
                />
                <Button label="Let’s go" icon="🚀" onPress={verifyCode} loading={busy} disabled={code.length < 6} testID="verify-code" />
                <View style={styles.row}>
                  <Button kind="ghost" label="Back to PIN sign-in" onPress={() => setStep('pin')} />
                  <Button kind="ghost" label="Resend" onPress={sendLink} />
                </View>
              </>
            )}
            <ErrorNote error={error} />
          </Card>
        </Animated.View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.six, marginBottom: Spacing.three },
  logo: { fontSize: 72, lineHeight: 84 },
  input: { borderWidth: 1.5, borderRadius: Radius.md, paddingHorizontal: Spacing.three, paddingVertical: 14, fontSize: 17 },
  code: { fontSize: 28, letterSpacing: 8, textAlign: 'center', fontWeight: '800' },
  row: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap' },
  divider: { borderTopWidth: 1, marginVertical: Spacing.one },
});
