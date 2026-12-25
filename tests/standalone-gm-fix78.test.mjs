import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const gm = readFileSync(new URL("standalone-gm.js", root), "utf8");
const grants = readFileSync(new URL("standalone-grants.js", root), "utf8");
const index = readFileSync(new URL("index.html", root), "utf8");

// Extract the real rollGmAffixes from standalone-gm.js and evaluate it.
const start = gm.indexOf("const rollGmAffixes =");
assert.ok(start >= 0, "rollGmAffixes found");
const end = gm.indexOf("};", start) + 2;
const rollGmAffixes = new Function(`${gm.slice(start, end)}; return rollGmAffixes;`)();

const clampTier = v => Math.max(1, Math.min(4, Math.floor(Number(v)) || 1));
const clampQuality = v => Math.max(0, Math.min(5, Math.floor(Number(v)) || 0));

test("fix78 GM gives T4 Q5 gear (tier no longer clamped to 3)", () => {
  const q = clampQuality(5), t = clampTier(4);
  assert.equal(q, 5);
  assert.equal(t, 4); // was 3 before fix78
  const item = { quality: q, tier: t, affixes: rollGmAffixes(q, t) };
  assert.equal(item.tier, 4);
  assert.equal(item.quality, 5);
  // Q5 affixes: 2 primary + crit + flee + skill, all scaled by tier 4
  assert.equal(item.affixes.length, 5);
  for (const a of item.affixes.slice(0, 2)) {
    assert.ok(["str","agi","vit","int","dex","luk"].includes(a.stat));
    assert.ok(a.value >= 16 && a.value <= 32 && a.value % 4 === 0, `primary ${a.value}`);
  }
  const crit = item.affixes.find(a => a.stat === "crit");
  assert.ok(crit.value >= 4 && crit.value <= 16 && crit.value % 4 === 0);
  const skill = item.affixes.find(a => a.stat === "skill");
  assert.ok(skill.value >= 0.12 && skill.value <= 0.28);
  // tier above 4 still clamps to 4, tier 0/empty falls back to 1
  assert.equal(clampTier(9), 4);
  assert.equal(clampTier(0), 1);
  assert.equal(clampTier(""), 1);
  // rollGmAffixes itself caps tier at 4
  const capped = rollGmAffixes(5, 99);
  assert.ok(capped[0].value <= 32);
});

test("fix78 grant publish + claim keep T4 Q5", () => {
  // publish side (standalone-gm.js grantGearTier/grantGearQuality)
  assert.match(gm, /tier: Math\.max\(1, Math\.min\(4, Math\.floor\(Number\(grantGearTier\.value\)\) \|\| 1\)\)/);
  assert.match(gm, /quality: Math\.max\(0, Math\.min\(5, Math\.floor\(Number\(grantGearQuality\.value\)\) \|\| 0\)\)/);
  // claim side (standalone-grants.js) no longer clamps tier to 3
  assert.match(grants, /tier: Math\.max\(1, Math\.min\(4, Math\.floor\(Number\(entry\.tier\)\) \|\| 1\)\)/);
  assert.ok(grants.includes("affixes: rollGrantAffixes(Math.max(0, Math.min(5, Math.floor(Number(entry.quality)) || 0)), Math.max(1, Math.min(4, Math.floor(Number(entry.tier)) || 1)))"));
  assert.doesNotMatch(grants, /Math\.min\(3, Math\.floor\(Number\(entry\.tier\)\)/);
  // simulated claim of a T4 Q5 grant entry
  const entry = { quality: 5, tier: 4 };
  assert.equal(clampTier(entry.tier), 4);
  assert.equal(clampQuality(entry.quality), 5);
});

test("fix78 source wiring + version", () => {
  assert.match(gm, /const t = Math\.max\(1, Math\.min\(4, Math\.floor\(Number\(gearTier\.value\)\) \|\| 1\)\)/);
  assert.match(gm, /const t = Math\.min\(4, Math\.max\(1, tier\)\)/);
  assert.doesNotMatch(gm, /Math\.min\(3, Math\.floor\(Number\(gearTier\.value\)\)/);
  assert.match(index, /20261226fix78/);
  assert.match(index, /ro-fix78-badge/);
  assert.match(index, /standalone-grants\.js\?v=20261226fix78/);
  assert.match(index, /standalone-gm\.js\?v=20261226fix78/);
});
