/**
 * Removes whitespace introduced when users copy a license key from an email or PDF.
 * The key itself remains otherwise unchanged; Keygen remains authoritative.
 */
export function normalizePeachLicenseKey(value: string): string {
  return value.replace(/\s+/g, "").trim();
}
