import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import React from "react";
import {createRoutesFromChildren, matchRoutes} from "react-router-dom";
import App from "../src/portals/admin/App.tsx";

// Reads the real Admin route table, so the test follows the app and not a copy of it.
function findRoutes(node) {
  if (!node || typeof node !== "object") return null;
  if (node.type?.name === "Routes") return node;
  for (const child of React.Children.toArray(node.props?.children)) {
    const found = findRoutes(child);
    if (found) return found;
  }
  return null;
}
const routes = createRoutesFromChildren(findRoutes(App()).props.children);
const screen = path => matchRoutes(routes, path).at(-1).route.element;
const redirectOf = path => screen(path).type?.name === "Navigate" ? screen(path).props : null;

test("old Admin chat bookmarks land on the pages that replaced them", () => {
  assert.deepEqual(redirectOf("/chat"), {to: "/student-chat", replace: true});
  assert.deepEqual(redirectOf("/ai-chat"), {to: "/", replace: true});
});

test("the two retired page files are gone", () => {
  for (const name of ["ChatMonitor", "AiChat"])
    assert.equal(existsSync(new URL("../src/portals/admin/admin/" + name + ".tsx", import.meta.url)), false, name);
});

test("the pages that stay still open their own screen", () => {
  for (const path of ["/student-chat", "/whatsapp", "/supervision", "/shortlists", "/finance"]) {
    assert.equal(matchRoutes(routes, path).at(-1).route.path, path.slice(1), path);
    assert.equal(redirectOf(path), null, path);
  }
});
