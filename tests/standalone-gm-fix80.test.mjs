import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const gm = readFileSync(new URL("standalone-gm.js", root), "utf8");
const cloud = readFileSync(new URL("standalone-cloud-save.js", root), "utf8");
const index = readFileSync(new URL("index.html", root), "utf8");
const soul = readFileSync(new URL("build/soul_linker-JI7_ZzFw.js", root), "utf8");
const start = gm.indexOf("const gmFix80Dyes =");
assert.ok(start >= 0);
const end = gm.indexOf("function injectGmExtras", start);
const { gmFix80Apply, gmFix80Dyes } = new Function(`${gm.slice(start, end)}; return { gmFix80Apply, gmFix80Dyes };`)();

test("fix80 unlock all catalog + 4 dyes, preserves worn/achievements", () => {
  const catalog = [5527, 5451, 2236, 1813, 5527, "x", -1];
  const r = gmFix80Apply({ owned: [999], worn: { Nekopp: { head_top: 5527 } } }, { kills: { moonlight: 5 }, dyes: ["Shadow"] }, catalog);
  assert.equal(r.catalog, 4);
  assert.deepEqual([...r.cosmetics.owned].sort((a,b)=>a-b), [999,1813,2236,5451,5527]);
  assert.equal(r.cosmetics.worn.Nekopp.head_top, 5527);
  assert.deepEqual(r.achievements.dyes, ["Shadow","Bronze Sentry","Blood Savage","Black Guard"]);
  assert.equal(r.achievements.kills.moonlight, 5);
  assert.deepEqual(gmFix80Dyes, ["Bronze Sentry","Blood Savage","Black Guard","Shadow"]);
  // empty save / empty catalog no crash
  const e = gmFix80Apply(null, null, []);
  assert.equal(e.ownedAfter, 0); assert.equal(e.dyesAfter, 4);
});

test("fix80 catalog source counts in bundle (kills22 + ball49 + xmas28)", () => {
  const i = soul.indexOf("en={},eo=");
  const seg = soul.slice(i, i + 2500);
  assert.equal((seg.match(/eo\(\d+/g) || []).length, 22);
  const ball = [...seg.matchAll(/As\(\d,"[^"]+",\[([^\]]+)\]/g)].reduce((n,m)=>n+m[1].split(",").length,0);
  assert.equal(ball, 49);
  assert.match(soul, /__roCosmeticCatalogIds/);
  assert.match(soul, /Object\.keys\(en\)\.map\(Number\)/);
});

test("fix80 wiring + version + merge union", () => {
  assert.match(gm, /外觀全解鎖/);
  assert.match(gm, /ro-survivors\.cosmetics\.v1/);
  assert.match(cloud, /fix80 L:/);
  assert.match(cloud, /owned: \[\.\.\.new Set/);
  assert.match(cloud, /dyes: \[\.\.\.new Set/);
  assert.match(index, /20261226fix80/); assert.match(index, /ro-fix80-badge/);
});
