/** How long the file link stays alive; Safari and older Firefox read the file only after the click. */
const REVOKE_AFTER_MS = 60_000;

/** Downloads the calendar file in the browser. */
export async function sharePlanFile(content: string, fileName: string): Promise<void> {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
  }
}
