/**
 * The telecaller menu on a phone: the four work pages sit on the bottom bar and every other page goes
 * under "More", so no label has to be squeezed until it breaks.
 */
export function phoneMenu<T>(work: T[], me: T[]) {
  return { bar: work.slice(0, 4), more: [...work.slice(4), ...me] };
}
