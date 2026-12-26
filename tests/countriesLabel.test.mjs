import test from "node:test";
import assert from "node:assert/strict";
import { countriesLabel } from "../src/portals/counselor/lib/countriesLabel.ts";

test("a document's countries stay short enough for one row", () => {
  assert.equal(countriesLabel([]), "All countries");
  assert.equal(countriesLabel(undefined), "All countries");
  assert.equal(countriesLabel(["New Zealand"]), "New Zealand");
  assert.equal(countriesLabel(["Canada", "UK", "USA"]), "Canada, UK, USA");
  assert.equal(countriesLabel(["Canada", "UK", "USA", "UAE"]), "4 countries");
});
