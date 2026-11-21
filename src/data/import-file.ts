/** Only PK-format XLSX plans are accepted (ROADMAP: plan formats other than PK XLSX are out of MVP). */
export function classifyPickedFile(name: string): 'xlsx' | 'unsupported' {
  return /.+\.xlsx$/i.test(name.trim()) ? 'xlsx' : 'unsupported';
}
