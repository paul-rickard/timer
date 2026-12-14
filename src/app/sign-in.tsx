import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { Button, Card, ErrorNote, Screen, Txt } from '@/components/ui';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { success, warn } from '@/lib/haptics';
import { supabase } from '@/lib/supabase';

export default function SignIn() {
  const t = useTheme();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async () => {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      // Web: the emailed link brings you straight back here, signed in.
      options: Platform.OS === 'web' ? { emailRedirectTo: window.location.origin } : undefined,
    });
    setBusy(false);
    if (error) {
      warn();
      setError(error.message);
    } else {
      setStep('code');
    }
  };

  const verify = async () => {
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) {
      warn();
      setError(error.message);
    } else {
      success();
    }
  };

  const input = [styles.input, { backgroundColor: t.background, color: t.text, borderColor: t.border, fontFamily: Fonts.rounded }];

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Animated.View entering={FadeInUp.springify()} style={styles.hero}>
          <Txt style={styles.logo}>⏱️</Txt>
          <Txt variant="title">Timer</Txt>
          <Txt muted style={{ textAlign: 'center' }}>
            Track your day in a tap. Submit it with a 🎉.
          </Txt>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(120).springify()}>
          <Card style={{ gap: Spacing.three }}>
            {step === 'email' ? (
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
                  onSubmitEditing={sendCode}
                  returnKeyType="send"
                />
                <Button label="Email me a code" onPress={sendCode} loading={busy} disabled={!email.includes('@')} testID="send-code" />
              </>
            ) : (
              <>
                <Txt variant="bodyBold">Check your email ({email}) 📬</Txt>
                <Txt muted>Tap the sign-in link in the email{Platform.OS === 'web' ? ' and this page will sign you in' : ''}, or enter the 6-digit code if the email has one.</Txt>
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
                  onSubmitEditing={verify}
                  autoFocus
                />
                <Button label="Let’s go" icon="🚀" onPress={verify} loading={busy} disabled={code.length < 6} testID="verify-code" />
                <View style={styles.row}>
                  <Button kind="ghost" label="Use a different email" onPress={() => setStep('email')} />
                  <Button kind="ghost" label="Resend" onPress={sendCode} />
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
});
