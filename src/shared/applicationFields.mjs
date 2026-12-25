export function applicationField(value) {
  if (typeof value !== 'string') return '';
  const text = value.trim();
  return /^(?:(?:program(?:me)?|course|intake) )?(?:not set|not provided|not sure|not decided|undecided|need guidance|unknown|n\/a|-|—)$/i.test(text) ? '' : text;
}
