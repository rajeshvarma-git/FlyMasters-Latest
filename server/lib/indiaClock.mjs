/** The time on the wall in India, whatever clock the server runs on. India has no summer time. */
export function indiaClock(now = new Date()) {
  const there = new Date(now.getTime() + 330 * 60_000);
  return { minutes: there.getUTCHours() * 60 + there.getUTCMinutes(), weekday: there.getUTCDay() || 7 };
}
