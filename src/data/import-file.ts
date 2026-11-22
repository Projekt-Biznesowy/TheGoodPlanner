/** Only PK-format XLSX plans are accepted (ROADMAP: plan formats other than PK XLSX are out of MVP). */
export function classifyPickedFile(name: string): 'xlsx' | 'unsupported' {
  return /.+\.xlsx$/i.test(name.trim()) ? 'xlsx' : 'unsupported';
}

/** Picker sizes are bytes; the prototype shows whole kilobytes ("412 KB"). */
export function formatFileSize(bytes: number | undefined): string {
  if (bytes === undefined) {
    return '—';
  }
  const kilobytes = Math.round(bytes / 1024).toString();
  return `${kilobytes.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} KB`;
}
