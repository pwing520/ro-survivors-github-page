import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const gm = readFileSync(new URL("standalone-gm.js", root), "utf8");
const index = readFileSync(new URL("index.html", root), "utf8");
const cloud = readFileSync(new URL("standalone-cloud-save.js", root), "utf8");
// Extract real helpers
const start = gm.indexOf("const gmFix79Affixes =");
assert.ok(start >= 0);
const end = gm.indexOf("function injectGmExtras", start);
const { gmFix79Affixes, gmFix79Apply } = new Function(`${gm.slice(start, end)}; return { gmFix79Affixes, gmFix79Apply };`)();

test("fix79 affixes STR+AGI max T4Q5", () => {
  assert.deepEqual(gmFix79Affixes(5, 4), [
    { stat: "str", value: 32 }, { stat: "agi", value: 32 },
    { stat: "crit", value: 16 }, { stat: "flee", value: 20 },
    { stat: "skill", skill: "basic", value: 0.28 },
  ]);
  assert.equal(gmFix79Affixes(0, 4).length, 0);
  assert.equal(gmFix79Affixes(5, 99)[0].value, 32);
});

test("fix79 equipped refine+10 + affix, uid and object forms", () => {
  const weapon = { uid: "w1", itemId: 1813, quality: 5, tier: 4, refine: 4, affixes: [{ stat: "luk", value: 16 }], cards: [1,2] };
  const armor = { uid: "a1", itemId: 2367, quality: 5, tier: 4, refine: 4, affixes: [] };
  const account = { inventory: [weapon, armor] };
  const characters = [{ name: "Nekopp", equipped: { weapon: "w1", armor } }];
  const done = gmFix79Apply(account, characters, "both");
  assert.equal(done.length, 2);
  assert.equal(weapon.refine, 10); assert.equal(armor.refine, 10);
  assert.equal(weapon.affixes[0].stat, "str"); assert.equal(weapon.affixes[1].stat, "agi");
  assert.deepEqual(weapon.cards, [1,2]); // cards untouched
  assert.ok(characters[0]._syncAt > 0);
  // refine-only leaves affixes, affix-only leaves refine
  weapon.refine = 4; gmFix79Apply(account, characters, "affix"); assert.equal(weapon.refine, 4);
  weapon.affixes = []; gmFix79Apply(account, characters, "refine"); assert.equal(weapon.refine, 10); assert.deepEqual(weapon.affixes, []);
  // missing uid / empty slot: no crash, not counted
  assert.equal(gmFix79Apply({ inventory: [] }, [{ name: "X", equipped: { weapon: "nope", armor: null } }], "both").length, 0);
});

test("fix79 wiring + version", () => {
  assert.match(gm, /已裝備精煉設\+10/);
  assert.match(gm, /詞綴重刷STR\/AGI/);
  assert.match(gm, /rollGmAffixes\(q, t, gearAffixMode\.value\)/);
  assert.match(index, /20261226fix79/); assert.match(index, /ro-fix79-badge/);
  assert.match(cloud, /fix79 L:/);
});
