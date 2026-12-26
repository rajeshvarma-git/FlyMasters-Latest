import {setImmediate as yieldTurn} from "node:timers/promises";
import {UserFacingError} from "../UserFacingError.mjs";
/**
 * University search for visitors to the public website. Read only.
 *
 * Visitors get published facts: school name, place, website, rank, and each course's name, level,
 * duration, fee, English score and scholarship. Import files, remarks and other internal columns
 * stay on the server. Text is compared by the start of each word, in any order, across the school
 * and its courses, so "data science toronto" finds a Data Science course at a Toronto school.
 *
 * The catalogue is large and changes rarely, so the words are kept in memory. The database is read
 * once to build them, then only for the 25 schools shown. The index is rebuilt after a change.
 */
const PAGE = 25;
const WORDS = { usa: ["usa"], us: ["usa"], america: ["usa"], uk: ["uk"], britain: ["uk"], england: ["uk"],
  cs: ["computer", "science"], cse: ["computer", "science"], ai: ["artificial", "intelligence"], ml: ["machine", "learning"],
  btech: ["bachelor"], ug: ["bachelor"], pg: ["master"], mtech: ["master"] };
const PHRASES = [[/\bunited states( of america)?\b/g, "usa"], [/\bunited kingdom\b|\bgreat britain\b/g, "uk"]];
const SKIP = new Set(["in", "at", "the", "of", "and", "for", "a", "an", "university", "universities", "college", "course", "courses", "degree"]);

const APOSTROPHE = /(?<=[\p{L}\p{N}])['’‘`´ʼ＇](?=\p{L})/gu;
/** An apostrophe inside a word joins it: "king's" is the one word "kings", in the search text and in the stored names alike. */
const joined = (value) => value.replace(APOSTROPHE, "");

/**
 * The words to look for. A word matches the start of a stored word, so "tor" finds Toronto. A word typed
 * with an apostrophe is a whole name, so it ends with a space and matches only that whole word:
 * "king's" finds King's College and not Kingston.
 */
export function searchWords(text) {
  let q = String(text || "").toLowerCase().normalize("NFKC").slice(0, 120).replace(APOSTROPHE, "\u0001").replace(/[^\p{L}\p{N}\u0001]+/gu, " ").trim();
  for (const [from, to] of PHRASES) q = q.replace(from, to);
  const whole = (word) => (word.includes("\u0001") ? word.replaceAll("\u0001", "") + " " : word);
  const all = q.split(" ").filter(Boolean).map(whole);
  const useful = all.filter((word) => !SKIP.has(word));
  return [...new Set((useful.length ? useful : all).flatMap((word) => WORDS[word] || [word]))].slice(0, 8);
}


/**
 * Import files write one level in many ways: "'bachelors'", "bachelors", "accelerated bachelors", "postgraduate".
 * A visitor who picks Bachelors means all of them, so each is filed under one short name. Anything else keeps its own.
 */
export const LEVELS = [["bachelors", /\b(bachelors?|undergraduate|ug)\b/], ["masters", /\b(masters?|postgraduate|pg)\b/], ["phd", /\b(ph\.? ?d|doctora(l|te))\b/]];
export function levelGroup(value) {
  const text = clean(value).toLowerCase();
  return LEVELS.find(([, pattern]) => pattern.test(text))?.[0] || text;
}

const RECHECK = 60000;

/** Lower-case words with a space before and after each, so ' ' + word matches the start of a word and ' ' + word + ' ' a whole word. */
const plain = (...parts) => " " + joined(parts.filter(Boolean).join(" ").toLowerCase().normalize("NFKC")).replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
/** Some imported names carry stray quotes. They are the same school, so they are shown once. */
const clean = (value) => String(value || "").replace(/\s+/g, " ").replace(/^[\s"'“”‘’]+|[\s"'“”‘’]+$/gu, "");
const COUNTRY = { "united kingdom": "UK", "great britain": "UK", "united states": "USA", "united states of america": "USA", us: "USA" };
const countryName = (value) => COUNTRY[clean(value).toLowerCase()] || clean(value);

const VERSION = `SELECT (SELECT concat(count(*), ' ', max(updated_at)) FROM catalog_programs) AS programs,
  (SELECT concat(count(*), ' ', max(updated_at)) FROM catalog_universities) AS schools,
  (SELECT concat(count(*)) FROM catalog_university_aliases) AS aliases, (SELECT show_qs FROM catalog_settings LIMIT 1) AS ranks`;

async function build(pool) {
  const version = JSON.stringify((await pool.query(VERSION)).rows[0]);
  const { rows } = await pool.query(`SELECT id, data->>'name' AS name, data->>'country' AS country, data->>'city' AS city,
      data->>'university_type' AS type, data->>'website_url' AS website, data->>'global_ranking' AS rank, data->>'ranking_year' AS rank_year
    FROM catalog_records WHERE table_name='universities' AND coalesce(data->>'is_active','true')='true' ORDER BY id`);
  const schools = new Map();
  const byId = new Map();
  for (const row of rows) {
    const name = clean(row.name);
    if (!name) continue;
    const country = countryName(row.country);
    const key = name.toLowerCase() + "|" + country.toLowerCase();
    let school = schools.get(key);
    if (!school) schools.set(key, school = { ids: [], name, country, city: null, type: null, website: null, rank: null, rank_year: null, courses: [] });
    school.ids.push(row.id);
    school.city ||= clean(row.city) || null;
    school.type ||= row.type || null;
    school.website ||= row.website || null;
    if (Number(row.rank) > 0 && !(school.rank <= Number(row.rank) && school.rank)) { school.rank = Number(row.rank); school.rank_year = row.rank_year; }
    byId.set(row.id, school);
  }
  for (const school of schools.values()) {
    school.title = plain(school.name);
    school.words = plain(school.name, school.city, school.country);
  }
  const levels = new Map(), fields = new Map(), money = new Map();
  const add = (map, key) => key && map.set(key, (map.get(key) || 0) + 1);
  // In steps, so building never holds up other requests for long.
  for (let after = ""; ;) {
    const page = await pool.query(`SELECT p.id, k.public_id, p.name, p.level, btrim(p.course) AS course, p.specialization, p.fee_amount::float8 AS fee, p.fee_currency AS currency
      FROM (SELECT * FROM catalog_programs WHERE id > $1 ORDER BY id LIMIT 10000) p JOIN catalog_school_keys k ON k.original=p.university_id
      WHERE p.active ORDER BY p.id`, [after]);
    let processed = 0;
    for (const row of page.rows) {
      if (++processed % 250 === 0) await yieldTurn();
      const school = byId.get(row.public_id);
      if (!school) continue;
      school.courses.push({ id: row.id, words: plain(row.name, row.course, row.specialization, row.level), title: String(row.name || "").toLowerCase(),
        level: levelGroup(row.level), field: row.course || "", fee: row.fee > 0 ? row.fee : 0, currency: row.currency || "" });
      add(levels, school.courses.at(-1).level);
      add(fields, row.course);
      if (row.fee > 0 && row.currency) add(money, school.country + "|" + row.currency);
    }
    const next = await pool.query("SELECT max(id) AS id FROM (SELECT id FROM catalog_programs WHERE id > $1 ORDER BY id LIMIT 10000) p", [after]);
    if (!next.rows[0].id) break;
    after = next.rows[0].id;
  }
  const popular = (map, max) => [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, max).map(([name]) => name);
  const countries = new Map();
  for (const school of schools.values()) {
    add(countries, school.country);
    school.courses.sort((a, b) => (a.title < b.title ? -1 : a.title > b.title ? 1 : 0));
  }
  const currencies = {};
  for (const pair of popular(money, money.size)) { const [country, currency] = pair.split("|"); currencies[country] ||= currency; }
  return { version, checked: Date.now(), schools: [...schools.values()], byId, currencies,
    options: { countries: [...countries].map(([name, n]) => ({ name, n })).sort((a, b) => a.name.localeCompare(b.name)),
      levels: popular(levels, 20), fields: popular(fields, 80).sort((a, b) => a.localeCompare(b)) } };
}

const indexes = new WeakMap();
// Readers keep the published snapshot while one replacement is built.
// An import during a build invalidates that candidate and queues one more pass.
function refresh(pool, state) {
  if (!state.pending) {
    state.pending = (async () => {
      do {
        state.dirty = false;
        await yieldTurn();
        const next = await build(pool);
        if (!state.dirty) state.current = next;
      } while (state.dirty);
      return state.current;
    })().finally(() => { state.pending = null; });
  }
  return state.pending;
}

export async function catalogueIndex(pool, { fresh = false } = {}) {
  if (!indexes.has(pool)) indexes.set(pool, {});
  const state = indexes.get(pool);
  if (fresh && state.pending) state.dirty = true;
  if (fresh || !state.current) return refresh(pool, state);
  const index = state.current;
  if (!state.pending && !state.checking && Date.now() - index.checked > RECHECK) {
    state.checking = true;
    void (async () => {
      const version = JSON.stringify((await pool.query(VERSION)).rows[0]);
      if (index === state.current && version !== index.version) await refresh(pool, state);
    })().catch(error => state.onError?.(error)).finally(() => {
      index.checked = Date.now();
      state.checking = false;
    });
  }
  return index;
}

export function prepareCatalogue(pool, onError, fresh = false) {
  const work = catalogueIndex(pool, {fresh});
  indexes.get(pool).onError = onError;
  return work.catch(error => onError?.(error));
}

const text = (value, max = 80) => (typeof value === "string" ? value.trim().slice(0, max) : "");
export function readFilters(query = {}) {
  const max = Number(query.max_fee);
  const offset = Number(query.offset || 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000)
    throw Object.assign(new UserFacingError("Invalid page."), { status: 400 });
  return { q: text(query.q, 120), words: searchWords(text(query.q, 120)), country: text(query.country), level: levelGroup(text(query.level)),
    field: text(query.field, 160), maxFee: Number.isFinite(max) && max > 0 ? max : null, offset };
}

const has = (words, word) => words.includes(" " + word);
/** The courses of a school that fit. A word may be in the school or the course, so naming the school gives all its courses. */
function fitting(school, filters, currency) {
  const left = filters.words.filter((word) => !has(school.words, word));
  return school.courses.filter((course) => (!filters.level || course.level === filters.level) && (!filters.field || course.field === filters.field) &&
    (!currency || (course.currency === currency && course.fee > 0 && course.fee <= filters.maxFee)) && left.every((word) => has(course.words, word)));
}
/** Best title match first. The list is already in name order. */
function best(courses, words) {
  if (!words.length) return courses;
  const hits = (course) => words.reduce((n, word) => n + (has(course.words, word) ? 1 : 0), 0);
  return courses.map((course) => [hits(course), course]).sort((a, b) => b[0] - a[0]).map(([, course]) => course);
}
// Fees are kept in the currency of the country, so a fee limit only means something for one country.
const feeCurrency = (index, filters) => (filters.maxFee && filters.country ? index.currencies[filters.country] : undefined);

export async function publicUniversities(pool, filters) {
  const index = await catalogueIndex(pool);
  const { words, country, offset } = filters;
  const currency = feeCurrency(index, filters);
  const byCourse = Boolean(filters.level || filters.field || currency);
  const exact = plain(filters.q);
  let found = [];
  for (const school of index.schools) {
    if (country && school.country !== country) continue;
    const named = words.every((word) => has(school.words, word));
    const courses = fitting(school, filters, currency);
    if (!courses.length && (byCourse || !named)) continue;
    const score = !words.length ? 0 : school.title === exact ? 4 : words.every((word) => has(school.title, word)) ? 3 : named ? 1 : 0;
    found.push({ school, courses, score });
  }
  found.sort((a, b) => b.score - a.score || (b.courses.length > 0) - (a.courses.length > 0) || (a.school.rank || 1e9) - (b.school.rank || 1e9) ||
    (a.school.title < b.school.title ? -1 : a.school.title > b.school.title ? 1 : 0));
  let similar = false;
  if (!found.length && !offset && words.length) {
    found = (await closest(pool, index, words.join(" "), country)).map((school) => ({ school, courses: school.courses }));
    similar = found.length > 0;
  }
  const shown = found.slice(offset, offset + PAGE).map(({ school, courses }) => ({ school, total: courses.length, first: best(courses, similar ? [] : words).slice(0, 3) }));
  const facts = await courseFacts(pool, shown.flatMap(({ first }) => first.map((course) => course.id)));
  return { similar, total: found.length, more: offset + PAGE < found.length,
    rows: shown.map(({ school, total, first }) => ({ ids: school.ids, name: school.name, country: school.country, city: school.city, type: school.type,
      website: school.website, rank: school.rank, rank_year: school.rank_year, programs_total: total, programs: first.map((course) => facts.get(course.id)).filter(Boolean) })),
    currency: (country && index.currencies[country]) || null, ...(offset ? {} : { options: index.options }) };
}

/** Nothing matched, so offer the closest school names for a spelling mistake. */
async function closest(pool, index, wanted, country) {
  if (wanted.length < 4) return [];
  const { rows: [extension] } = await pool.query("SELECT to_regprocedure('public.word_similarity(text,text)') IS NOT NULL AS ok");
  if (!extension.ok) return [];
  const schools = index.schools.filter((school) => !country || school.country === country);
  const { rows } = await pool.query(`SELECT i::int FROM unnest($2::text[]) WITH ORDINALITY AS s(name, i)
    WHERE public.word_similarity($1, name) > 0.45 ORDER BY public.word_similarity($1, name) DESC, i LIMIT 10`, [wanted, schools.map((school) => school.name)]);
  return rows.map(({ i }) => schools[i - 1]);
}

/** The published facts of these courses, read now, so a course hidden a moment ago is not shown. */
async function courseFacts(pool, ids) {
  if (!ids.length) return new Map();
  const { rows } = await pool.query(`SELECT p.id, p.name, p.level, p.duration, p.fee_text, p.ielts, p.intakes,
      coalesce(p.scholarship ~* '^\\s*(y|yes|true|available)', false) AS scholarship
    FROM catalog_programs p JOIN catalog_school_keys k ON k.original=p.university_id
      JOIN catalog_universities u ON u.id=k.canonical AND u.active WHERE p.active AND p.id=ANY($1::text[])`, [ids]);
  return new Map(rows.map((row) => [row.id, row]));
}

/** All courses of one school that fit the same filters. `ids` are the ids given in its search result. */
export async function publicCourses(pool, ids, filters) {
  const index = await catalogueIndex(pool);
  const school = [ids].flat().slice(0, 20).map((id) => index.byId.get(id)).find(Boolean);
  if (!school) return { rows: [], more: false };
  const courses = best(fitting(school, filters, feeCurrency(index, filters)), filters.words);
  const shown = courses.slice(filters.offset, filters.offset + 50);
  const facts = await courseFacts(pool, shown.map((course) => course.id));
  return { rows: shown.map((course) => facts.get(course.id)).filter(Boolean), more: filters.offset + 50 < courses.length };
}
