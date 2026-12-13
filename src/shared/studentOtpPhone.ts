// Legacy national numbers are Indian. Require + for other calling codes.
// Ten-digit international identities are ambiguous in the legacy message store.
export function studentOtpPhone(input: unknown): string | null {
  if (typeof input !== 'string' || !/^\+?[0-9 ()-]+$/.test(input.trim())) return null;
  const value = input.replace(/[ ()-]/g, '').trim();
  if (/^0?[6-9]\d{9}$/.test(value)) return '91' + value.slice(-10);
  if (/^\+?91[6-9]\d{9}$/.test(value)) return value.replace(/^\+/, '');
  if (value.startsWith('+91')) return null;
  return /^\+[1-9]\d{10,14}$/.test(value) ? value.slice(1) : null;
}
