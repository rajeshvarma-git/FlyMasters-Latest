const DAY = 86400000;
const real = value => {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value + "T00:00:00Z") : NaN;
  return Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value ? null : time;
};

/** Real start and end dates in order, with the days counted here. Null when they are not usable. */
export function leaveDates(body) {
  const start = String(body?.start_date || "").slice(0, 10);
  const end = String(body?.end_date || start).slice(0, 10);
  const from = real(start), to = real(end);
  if (from === null || to === null || to < from) return null;
  return { start, end, days: Math.round((to - from) / DAY) + 1 };
}

/** Select list: plain calendar days. A date sent as a timestamp shows one day early in India. */
export const LEAVE_DAYS = ", start_date::text AS start_date, end_date::text AS end_date";
