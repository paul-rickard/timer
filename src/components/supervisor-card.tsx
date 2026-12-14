import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useProfile, useSetSupervisor } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { success, warn } from '@/lib/haptics';
import { isEmail, normaliseEmail } from '@/lib/org';

import { Button, Card, Txt } from './ui';

/** "Who do you report to?" Sharing my time with my supervisor (and their supervisors). */
export function SupervisorCard() {
  const t = useTheme();
  const profile = useProfile();
  const save = useSetSupervisor();
  const current = profile.data?.supervisor_email ?? null;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    setValue(current ?? '');
    setError(null);
    setEditing(true);
  };

  const onSave = async () => {
    const email = normaliseEmail(value);
    if (!isEmail(email)) return setError('That doesn’t look like an email address');
    if (email === profile.data?.email?.toLowerCase()) return setError('You can’t be your own supervisor 🙂');
    try {
      await save.mutateAsync(email);
      success();
      setEditing(false);
    } catch (e) {
      warn();
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onRemove = async () => {
    if (!(await confirm('Remove your supervisor?', 'They (and anyone above them) will no longer see your time.', 'Remove', true)))
      return;
    try {
      await save.mutateAsync(null);
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Card style={{ gap: Spacing.two }}>
      <Txt variant="caption" muted>
        Your supervisor
      </Txt>
      {!editing ? (
        <>
          <Txt variant="bodyBold" testID="my-supervisor">
            {current ? `🧑‍💼 ${current}` : 'Not set'}
          </Txt>
          <Txt variant="small" muted>
            {current
              ? 'They can see your time, and so can anyone they report to. They can’t change it.'
              : 'Add the email of the person you report to so they can see your time.'}
          </Txt>
          <Button
            label={current ? 'Change supervisor' : 'Add supervisor'}
            kind="secondary"
            onPress={start}
            testID="edit-supervisor"
          />
        </>
      ) : (
        <>
          <TextInput
            testID="supervisor-input"
            value={value}
            onChangeText={(v) => {
              setValue(v);
              setError(null);
            }}
            placeholder="boss@company.com"
            placeholderTextColor={t.textSecondary}
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            keyboardType="email-address"
            inputMode="email"
            onSubmitEditing={onSave}
            style={[
              styles.input,
              { backgroundColor: t.backgroundSelected, borderColor: error ? t.danger : t.border, color: t.text, fontFamily: Fonts.rounded },
            ]}
          />
          {error && (
            <Txt variant="small" color={t.danger}>
              {error}
            </Txt>
          )}
          <Txt variant="small" muted>
            They’ll see your time once they sign in to Timer with this email.
          </Txt>
          <View style={styles.row}>
            <Button label="Save" icon="💾" onPress={onSave} loading={save.isPending} style={{ flex: 1 }} testID="save-supervisor" />
            <Button label="Cancel" kind="ghost" onPress={() => setEditing(false)} />
          </View>
          {current && <Button label="Remove supervisor" kind="ghost" onPress={onRemove} testID="remove-supervisor" />}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  input: { borderWidth: 1.5, borderRadius: Radius.md, paddingHorizontal: Spacing.three, paddingVertical: Spacing.three, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
});
