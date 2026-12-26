/** One line of the student's own ranking, as the preferences route returns it. */
export type RankedChoice = { rank: number; name: string };
/** Rankings already loaded, by lead id. */
export type RankingByLead = Record<string, RankedChoice[] | undefined>;

const plain = (name: unknown) => String(name || "").trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Puts each student's cards in that student's own order.
 * Cards of different students keep the places they had; only a student's own cards swap among themselves.
 * A card the student did not rank goes after the ranked ones. With no ranking loaded nothing moves.
 */
export function orderByStudentRanking<T extends { university_name?: string | null }>(
  rows: T[],
  leadOf: (row: T) => string,
  ranking: RankingByLead,
): T[] {
  const result = [...rows];
  const places = new Map<string, number[]>();
  rows.forEach((row, index) => {
    const lead = leadOf(row);
    if (!lead || !ranking[lead]?.length) return;
    places.set(lead, [...(places.get(lead) || []), index]);
  });
  for (const [lead, indexes] of places) {
    if (indexes.length < 2) continue;
    const rankOf = new Map<string, number>();
    for (const choice of ranking[lead] || []) if (!rankOf.has(plain(choice.name))) rankOf.set(plain(choice.name), choice.rank);
    const position = (index: number) => rankOf.get(plain(rows[index].university_name)) ?? Number.POSITIVE_INFINITY;
    // Equal ranks keep the order they came in.
    const sorted = [...indexes].sort((a, b) => position(a) - position(b) || a - b);
    indexes.forEach((place, i) => { result[place] = rows[sorted[i]]; });
  }
  return result;
}

/** The leads whose ranking is worth loading: those with two or more cards. */
export function leadsToRank<T>(rows: T[], leadOf: (row: T) => string): string[] {
  const count = new Map<string, number>();
  for (const row of rows) {
    const lead = leadOf(row);
    if (lead) count.set(lead, (count.get(lead) || 0) + 1);
  }
  return [...count].filter(([, n]) => n > 1).map(([lead]) => lead).sort();
}
