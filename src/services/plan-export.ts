import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Saves the calendar file in the app cache and opens the system share sheet (save to Files, Mail, Calendar…). */
export async function sharePlanFile(content: string, fileName: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device');
  }
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(content);
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/calendar',
    UTI: 'com.apple.ical.ics',
    dialogTitle: 'Eksportuj plan',
  });
}
