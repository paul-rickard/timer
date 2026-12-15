import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useAllTaskTypes, useFetchMyEntries, useProfile, useRoles } from '@/lib/api';
import { notify } from '@/lib/confirm';
import { entriesCsv } from '@/lib/csv';
import { success } from '@/lib/haptics';
import { shareCsv } from '@/lib/share-csv';
import { exportRanges, fromDateKey, type DateRange } from '@/lib/time';

import { Button, Card, Txt } from './ui';

const short = (key: string) => fromDateKey(key).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Download your own time as a CSV (opens the share sheet on iPhone). */
export function MyCsvCard() {
  const profile = useProfile();
  const tasks = useAllTaskTypes();
  const roles = useRoles();
  const fetchMine = useFetchMyEntries();
  const [busy, setBusy] = useState<string | null>(null);
  const ranges = exportRanges();

  const download = async (range: DateRange) => {
    if (!profile.data || busy) return;
    setBusy(range.id);
    try {
      const entries = await fetchMine(range.from, range.to);
      if (entries.length === 0) {
        notify('Nothing to download', `No time logged ${range.label.toLowerCase()} (${short(range.from)} – ${short(range.to)}).`);
        return;
      }
      const csv = entriesCsv(entries, tasks.data ?? [], [profile.data], roles.data ?? []);
      await shareCsv(`my-time_${range.from}_to_${range.to}.csv`, csv);
      success();
    } catch (e) {
      notify('Download failed', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card style={{ gap: Spacing.two }}>
      <Txt variant="caption" muted>
        ⬇️ Download my time
      </Txt>
      <Txt variant="small" muted>
        A spreadsheet (CSV) of your entries, with notes.
      </Txt>
      <View style={styles.grid}>
        {ranges.map((r) => (
          <Button
            key={r.id}
            label={busy === r.id ? 'Preparing…' : r.label}
            kind="secondary"
            onPress={() => download(r)}
            disabled={busy != null}
            style={styles.button}
            testID={`csv-${r.id}`}
          />
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  button: { flexGrow: 1, flexBasis: '45%' },
});
