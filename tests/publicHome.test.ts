// Public home page, keeping the original design:
// the destination guides section is hidden when there are no guides, "Explore Destinations" no longer
// always opens the United States, and the contact form lists the catalogue's countries.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contactCountries, loadContactCountries } from "../src/portals/student/lib/contactCountries";

const read = (path: string) => readFileSync(new URL("../src/portals/student/" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("contact form: the countries are the catalogue's countries, in the catalogue's order, then Other", () => {
  const catalogue = [{ name: "Canada", n: 12 }, { name: "USA", n: 40 }, { name: "Ireland", n: 3 }, { name: "Malta", n: 0 }];
  assert.deepEqual(contactCountries(catalogue), ["Canada", "USA", "Ireland", "Other"]);
});

test("contact form: with an empty catalogue, or none, the visitor can still choose Other", () => {
  assert.deepEqual(contactCountries([]), ["Other"]);
  assert.deepEqual(contactCountries(undefined), ["Other"]);
  assert.deepEqual(contactCountries([{ name: " ", n: 4 }, { name: "Other", n: 2 }]), ["Other"], "no blank and no second Other");
});

test("contact form: the list is read from the same public search the catalogue page uses", async () => {
  const asked: string[] = [];
  const ok = (async (url: string) => { asked.push(String(url)); return new Response(JSON.stringify({ rows: [], total: 0, more: false, similar: false, currency: null, options: { countries: [{ name: "Germany", n: 9 }], levels: [], fields: [] } }), { status: 200 }); }) as unknown as typeof fetch;
  assert.deepEqual(await loadContactCountries(ok), ["Germany", "Other"]);
  assert.match(asked[0], /\/api\/public\/universities\?/);
  const down = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
  assert.deepEqual(await loadContactCountries(down), ["Other"], "a failed load never breaks the form");
  const refused = (async () => new Response("{}", { status: 500 })) as unknown as typeof fetch;
  assert.deepEqual(await loadContactCountries(refused), ["Other"]);
});

test("contact form: no fixed list of countries is left in the page", () => {
  const form = read("components/ContactSection.tsx");
  for (const old of ['value="usa"', 'value="canada"', 'value="uk"', 'value="netherlands"']) assert.ok(!form.includes(old), old);
  assert.match(form, /loadContactCountries\(\)/);
  assert.match(form, /\{countries\.map\(\(?country\)? => \(?\s*<SelectItem key=\{country\} value=\{country\}>\{country\}<\/SelectItem>/);
  assert.match(form, /<Select name="Country" key=\{'country'\+formKey\}>/, "the field keeps its name, so the server still receives it");
});

test("hero: Explore Destinations opens the catalogue of every country, not one country", () => {
  const hero = read("components/Enhanced3DHero.tsx");
  assert.ok(!hero.includes('to="/destinations/united-states"'));
  const link = hero.match(/<Link to="([^"]+)">(?:(?!<Link)[\s\S])*?Explore Destinations/);
  assert.equal(link?.[1], "/universities");
});

test("home: the destination guides section shows nothing when there are no guides", () => {
  const guides = read("components/EnhancedCountryGuides.tsx");
  const afterLoading = guides.slice(guides.indexOf("if (loading) {"));
  const hide = afterLoading.indexOf("if (!countries.length) return null;");
  assert.ok(hide > 0 && hide < afterLoading.indexOf("Study Destination"), "the empty check comes before the heading is drawn");
});
