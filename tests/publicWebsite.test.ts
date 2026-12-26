// Public website: BUG-23 (no internal panel on the home page), BUG-19 (every country link opens a
// real page) and BUG-25 (the contact form saves through the server and shows the result).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { destinationFor, destinationSlug } from "../src/portals/student/lib/destinations";
import { DestinationUniversities } from "../src/portals/student/components/DestinationUniversities";
import { contactFields, sendContact } from "../src/portals/student/lib/publicContact";

const file = (path: string) => new URL("../src/portals/student/" + path, import.meta.url);
const read = (path: string) => readFileSync(file(path), "utf8");

test("BUG-23: the home page has no internal debug panel, for any visitor", () => {
  const home = read("pages/Index.tsx");
  assert.doesNotMatch(home, /AdminTestComponent/);
  assert.equal(existsSync(file("components/AdminTestComponent.tsx")), false, "the panel's file is gone");
  for (const path of ["pages/Index.tsx", "components/Header.tsx"]) assert.doesNotMatch(read(path), /Admin Access Debug/);
  // What is left of that section is the Admin shortcut, and only an Admin gets the section at all.
  assert.match(home, /\{user && isAdmin && \(\s*<section/);
});

// A catalogue with eleven countries, named the way the public search reports them.
const countries = ["Australia", "Canada", "France", "Germany", "Hungary", "Ireland", "Italy", "New Zealand", "UK", "USA", "UAE"].map((name, i) => ({ name, n: 10 + i }));

test("BUG-19: every catalogue country has a destination address that opens its university list", () => {
  for (const country of countries) {
    const found = destinationFor(destinationSlug(country.name), countries);
    assert.ok(found, country.name);
    assert.equal(found.country, country.name);
    assert.equal(found.universities, country.n);
    assert.equal(found.href, "/universities?country=" + encodeURIComponent(country.name));
  }
  // The addresses the site already links to, and the usual ways of writing them.
  for (const [slug, country, title] of [["united-states", "USA", "United States"], ["usa", "USA", "United States"], ["united-kingdom", "UK", "United Kingdom"],
    ["uk", "UK", "United Kingdom"], ["new-zealand", "New Zealand", "New Zealand"], ["Canada", "Canada", "Canada"], ["united-arab-emirates", "UAE", "United Arab Emirates"]]) {
    const found = destinationFor(slug, countries);
    assert.equal(found?.country, country, slug);
    assert.equal(found?.title, title, slug);
  }
  assert.equal(destinationSlug("USA"), "united-states");
  assert.equal(destinationSlug("New Zealand"), "new-zealand");
});

test("BUG-19: an address that is not a country, or a country with no universities, is still Not Found", () => {
  for (const slug of ["atlantis", "", "united", "../admin", undefined]) assert.equal(destinationFor(slug as string, countries), null, String(slug));
  assert.equal(destinationFor("japan", countries), null);
  assert.equal(destinationFor("canada", []), null);
});

test("BUG-19: the country page names the country and links to its universities", () => {
  const found = destinationFor("united-states", countries)!;
  const html = renderToStaticMarkup(React.createElement(StaticRouter, { location: "/destinations/united-states" }, React.createElement(DestinationUniversities, { destination: found })));
  assert.match(html, /<h1[^>]*>.*United States.*<\/h1>/s);
  assert.match(html, /19 universities/);
  assert.match(html, /href="\/universities\?country=USA"/);
  assert.doesNotMatch(html, /Country Not Found/);
  const page = read("pages/CountryDetail.tsx");
  assert.match(page, /destinationFor\(/);
  assert.match(page, /<DestinationUniversities\b/);
});

const filled = () => {
  const data = new FormData();
  for (const [key, value] of [["Name", " Asha Rao "], ["Phone", "+91 98765 43210"], ["Email", "asha@example.test"], ["Country", "canada"], ["Level", "masters"], ["Message", "Fees?"]]) data.set(key, value);
  return data;
};
const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

test("BUG-25: the form is sent to the server's contact route, with every field", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const result = await sendContact(filled(), async (url, init) => { calls.push({ url: String(url), init: init! }); return new Response(JSON.stringify({ ok: true }), { status: 200 }); });
  assert.deepEqual(result, { ok: true, message: "Thank you. Your message has reached our team. We will get back to you within 24 hours." });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/api\/public\/contact$/);
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { name: "Asha Rao", phone: "+91 98765 43210", email: "asha@example.test", country: "canada", level: "masters", message: "Fees?" });
  assert.deepEqual(contactFields(new FormData()), { name: "", phone: "", email: "", country: "", level: "", message: "" });
});

test("BUG-25: a refusal shows the server's reason, and a failure says so plainly", async () => {
  assert.deepEqual(await sendContact(filled(), reply(400, { error: "Enter a valid phone number with country code." })), { ok: false, message: "Enter a valid phone number with country code." });
  assert.deepEqual(await sendContact(filled(), reply(429, { error: "Please wait 15 minutes before sending another enquiry." })), { ok: false, message: "Please wait 15 minutes before sending another enquiry." });
  const fallback = "Your message could not be sent. Please try again, or call or WhatsApp us.";
  assert.deepEqual(await sendContact(filled(), reply(500, {})), { ok: false, message: fallback });
  assert.deepEqual(await sendContact(filled(), async () => new Response("<html>", { status: 502 })), { ok: false, message: fallback });
  assert.deepEqual(await sendContact(filled(), async () => { throw new TypeError("offline"); }), { ok: false, message: "Your message could not be sent. Check your internet and try again." });
});

test("BUG-25: the form no longer opens an email app, and it has a place for the result", () => {
  const form = read("components/ContactSection.tsx");
  const handler = form.slice(form.indexOf("<form"), form.indexOf("</form>"));
  assert.doesNotMatch(handler, /mailto:|window\.location/);
  assert.match(form, /sendContact\(/);
  assert.match(handler, /role="status"/);
  assert.match(handler, /role="alert"/);
  assert.doesNotMatch(handler, /by email/);
  // The contact details beside the form keep their own email links.
  assert.match(form, /href="mailto:krishna@flymasters\.in"/);
});
