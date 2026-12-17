import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import loadConfig from "tailwindcss/loadConfig.js";
import resolveConfig from "tailwindcss/resolveConfig.js";

const config = loadConfig(fileURLToPath(new URL("../tailwind.config.ts", import.meta.url)));
const colors = resolveConfig(config).theme.colors;

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
    const c = parseInt(pair, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test("UX-01 staff sign-in student prompt and link meet 4.5:1 on navy", () => {
  const source = readFileSync(new URL("../src/shared/StaffSignIn.tsx", import.meta.url), "utf8");
  const bg = source.match(/bg-navy-(\d+)/)[1];
  const dark = luminance(colors.navy[bg]);
  const prompt = source.match(/<p className="([^"]+)">\s*Looking for the student portal\?[\s\S]*?<a [^>]*className="([^"]+)"/);
  assert.ok(prompt);
  for (const className of prompt.slice(1)) {
    const [, palette, shade] = className.match(/text-([a-z]+)-(\d+)/);
    const ratio = (luminance(colors[palette][shade]) + 0.05) / (dark + 0.05);
    assert.ok(ratio >= 4.5, className + " contrast " + ratio);
  }
});
