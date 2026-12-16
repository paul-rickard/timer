import { type ComponentRef, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  type TextInputKeyPressEvent,
  type TextInputProps,
  type TextInputSelectionChangeEvent,
  View,
} from 'react-native';

import { Radius, Spacing, withAlpha } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useProfile, useProjects, useProjectSuggestions, useRoles } from '@/lib/api';
import { light } from '@/lib/haptics';
import { completeTag, hasTag, rankSuggestions, type Suggestion, tagAtCaret, tagOptions, toggleTag } from '@/lib/projects';

import { Txt } from './ui';

/** Stop-sheet ranking (yours, your role, popular), from the server's aggregates. */
export function useRankedProjects() {
  const stats = useProjectSuggestions();
  return useMemo(() => rankSuggestions(stats.data ?? []), [stats.data]);
}

/**
 * A note field that suggests #projects while you type a tag.
 * Same ranking as the stop sheet, then every other project; or "New project #…".
 */
export function ProjectNoteInput({
  value,
  onChangeText,
  onSubmitEditing,
  onFocus,
  onBlur,
  style,
  ...rest
}: Omit<TextInputProps, 'value' | 'onChangeText'> & { value: string; onChangeText: (text: string) => void }) {
  const t = useTheme();
  const ranked = useRankedProjects();
  const projects = useProjects();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [caret, setCaret] = useState(value.length);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  // Set once after a completion, so the caret lands after the inserted tag.
  const [forced, setForced] = useState<{ start: number; end: number } | undefined>();

  const at = focused ? tagAtCaret(value, Math.min(caret, value.length)) : null;
  const options = at ? tagOptions(at.query, ranked, projects.data ?? []) : [];
  const open = options.length > 0;
  const activeIndex = Math.min(active, Math.max(options.length - 1, 0));

  const apply = (i: number) => {
    const o = options[i];
    if (!o) return;
    light();
    const next = completeTag(value, Math.min(caret, value.length), o.name);
    onChangeText(next.text);
    setCaret(next.caret);
    setForced({ start: next.caret, end: next.caret });
    setActive(0);
    input.current?.focus();
  };

  const onSelectionChange = (e: TextInputSelectionChangeEvent) => {
    setCaret(e.nativeEvent.selection.end);
    if (forced) setForced(undefined);
  };

  // Web: arrows move through the list, Enter/Tab picks, Escape closes.
  const onKeyPress = (e: TextInputKeyPressEvent) => {
    const key = e.nativeEvent.key;
    const prevent = () => (e as unknown as { preventDefault?: () => void }).preventDefault?.();
    if (!open) {
      // Web ignores submitBehavior: Return closes the keyboard here too, never a new line.
      if (Platform.OS === 'web' && key === 'Enter' && !(e.nativeEvent as { shiftKey?: boolean }).shiftKey) {
        prevent();
        input.current?.blur();
      }
      return;
    }
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      prevent();
      setActive((activeIndex + (key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
    } else if (key === 'Enter' || key === 'Tab') {
      prevent();
      apply(activeIndex);
    } else if (key === 'Escape') {
      prevent();
      setFocused(false);
    }
  };

  return (
    <View style={{ gap: Spacing.two }}>
      {open && (
        <View testID="tag-options" style={[styles.options, { backgroundColor: t.background, borderColor: t.border }]}>
          {options.map((o, i) => (
            <Pressable
              key={o.kind === 'create' ? `new-${o.name}` : o.id}
              testID={o.kind === 'create' ? 'tag-option-new' : `tag-option-${o.name}`}
              accessibilityRole="button"
              onPress={() => apply(i)}
              style={({ pressed, hovered }) => [
                styles.option,
                { backgroundColor: pressed || hovered || i === activeIndex ? t.backgroundSelected : 'transparent' },
              ]}>
              <Txt variant="bodyBold" numberOfLines={1} color={o.kind === 'create' ? t.primary : t.text}>
                {o.kind === 'create' ? `＋ New project #${o.name}` : `#${o.name}`}
              </Txt>
              {(o.kind === 'create' || !!o.hint) && (
                <Txt variant="caption" muted numberOfLines={1}>
                  {o.kind === 'create' ? 'Shared with everyone once saved' : o.hint}
                </Txt>
              )}
            </Pressable>
          ))}
        </View>
      )}
      <TextInput
        ref={input}
        {...rest}
        value={value}
        onChangeText={(text) => {
          onChangeText(text);
          setActive(0);
        }}
        selection={forced}
        onSelectionChange={onSelectionChange}
        onKeyPress={onKeyPress}
        // iOS "Twitter" layout: # and @ sit beside the space bar.
        keyboardType={Platform.OS === 'ios' ? 'twitter' : 'default'}
        returnKeyType="done"
        // Return picks a suggestion (keeping the keyboard up) or closes the keyboard; no new lines.
        submitBehavior={open ? 'submit' : 'blurAndSubmit'}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        // Let a tap on an option land before the list closes.
        onBlur={(e) => {
          setTimeout(() => setFocused(false), 150);
          onBlur?.(e);
        }}
        onSubmitEditing={(e) => {
          if (open) apply(activeIndex);
          else onSubmitEditing?.(e);
        }}
        style={style}
      />
    </View>
  );
}

/** "Which project?" chips in three tiers. Tapping one adds or removes its #tag in the note. */
export function ProjectChips({ note, onChange }: { note: string; onChange: (note: string) => void }) {
  const t = useTheme();
  const ranked = useRankedProjects();
  const profile = useProfile();
  const roleName = useRoles().data?.find((r) => r.id === profile.data?.role_id)?.name;
  const tiers: { key: string; title: string; color: string; items: Suggestion[] }[] = [
    { key: 'yours', title: 'Yours', color: t.primary, items: ranked.yours },
    { key: 'role', title: roleName ? `Popular in ${roleName}` : 'Popular in your role', color: t.success, items: ranked.role },
    { key: 'all', title: 'Popular across all roles', color: t.warning, items: ranked.all },
  ].filter((x) => x.items.length > 0);

  if (tiers.length === 0) {
    return (
      <Txt variant="small" muted testID="project-chips-empty">
        No projects yet. Type <Txt variant="small" style={{ fontWeight: '800' }}>#</Txt> and a name to start one,
        e.g. #SYD5-Fitout
      </Txt>
    );
  }

  return (
    <View style={{ gap: Spacing.two }} testID="project-chips">
      {tiers.map((tier) => (
        <View key={tier.key} style={{ gap: Spacing.one }}>
          <View style={styles.tierHead}>
            <View style={[styles.tierKey, { backgroundColor: tier.color }]} />
            <Txt variant="caption" muted>
              {tier.title}
            </Txt>
          </View>
          <View style={styles.chips}>
            {tier.items.map((s) => {
              const on = hasTag(note, s.name);
              return (
                <Pressable
                  key={s.id}
                  testID={`project-chip-${s.name}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${on ? 'Remove' : 'Add'} project ${s.name}`}
                  onPress={() => {
                    light();
                    onChange(toggleTag(note, s.name));
                  }}
                  style={({ pressed }) => [
                    styles.chip,
                    on
                      ? { backgroundColor: t.primary, borderColor: t.primary }
                      : { backgroundColor: withAlpha(tier.color, pressed ? 0.25 : 0.1), borderColor: withAlpha(tier.color, 0.45) },
                  ]}>
                  <Txt variant="small" color={on ? t.primaryText : t.text} numberOfLines={1}>
                    {on ? '✓ ' : ''}#{s.name}
                    {!!s.why && (
                      <Txt variant="caption" color={on ? withAlpha(t.primaryText, 0.8) : t.textSecondary}>
                        {'  '}
                        {s.why}
                      </Txt>
                    )}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  options: { borderWidth: 1, borderRadius: Radius.md, overflow: 'hidden' },
  option: { gap: 2, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  tierHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  tierKey: { width: 8, height: 8, borderRadius: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: { maxWidth: '100%', paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderRadius: Radius.pill, borderWidth: 1 },
});
