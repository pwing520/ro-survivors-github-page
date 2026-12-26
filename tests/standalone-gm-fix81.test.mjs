import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const gm = readFileSync(new URL("standalone-gm.js", root), "utf8");
const index = readFileSync(new URL("index.html", root), "utf8");
const start = gm.indexOf("const gmFix81Jobs =");
assert.ok(start >= 0);
const end = gm.indexOf("function injectGmExtras", start);
const { gmFix81Apply, gmFix81Jobs } = new Function(`${gm.slice(start, end)}; return { gmFix81Apply, gmFix81Jobs };`)();

test("fix81 new char -> dancer (bard+f, gypsy) Lv99/Job167 three-branch", () => {
  const c = { name: "第三隻", job: "archer", level: 1, jobLevel: 1, look: { gender: "m" }, talents: { old: 5 }, skills: ["double_strafe"] };
  const r = gmFix81Apply(c, "bard", "f");
  assert.equal(r.job, "bard"); assert.equal(c.look.gender, "f");
  assert.equal(c.level, 99); assert.equal(c.jobLevel, 167);
  assert.equal(c.gmSpecUnlock, true);
  assert.deepEqual([c.spec, c.secondarySpec, c.tertiarySpec], [0, 1, 2]);
  assert.equal(c.advancedJob, "gypsy"); assert.equal(c.glastRescued, true);
  assert.deepEqual(c.talents, {}); assert.deepEqual(c.skills, []);
  assert.ok(c._syncAt > 0);
});

test("fix81 male bard -> clown, invalid job no change, job list complete", () => {
  const c = { name: "x", job: "novice", look: {} };
  assert.equal(gmFix81Apply(c, "bard", "m").advancedJob, "clown");
  assert.equal(gmFix81Apply(c, "dancer", "f"), null);
  assert.equal(gmFix81Apply(null, "bard", "f"), null);
  assert.equal(gmFix81Jobs.length, 23);
  assert.ok(gmFix81Jobs.some(([id]) => id === "gunslinger"));
});

test("fix81 wiring + version", () => {
  assert.match(gm, /GM轉職（只給達令）/);
  assert.match(index, /20261226fix81/); assert.match(index, /ro-fix81-badge/);
});
