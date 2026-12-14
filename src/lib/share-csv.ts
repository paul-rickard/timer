import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Native: write to cache and open the share sheet (Mail, Files, Slack...). */
export async function shareCsv(filename: string, csv: string): Promise<void> {
  const file = new File(Paths.cache, filename);
  if (file.exists) file.delete();
  file.create();
  file.write(csv);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: filename });
}
