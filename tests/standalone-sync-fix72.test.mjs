import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.window = { addEventListener() {} };
globalThis.document = { getElementById: () => null, body: { classList: { contains: () => false } },
  createElement: () => ({ style: {}, append() {}, addEventListener() {} }) };
globalThis.location = { search: "" };
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { mergeSaves } = await import("../ro-survivors-frontend-2026-12-02/standalone-cloud-save.js");

const soul = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js", import.meta.url), "utf8");
const index = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/index.html", import.meta.url), "utf8");
const standalone = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/standalone-cloud-save.js", import.meta.url), "utf8");

// Extract the real fix72 block from soul_linker and run it with stubs.
const block = soul.slice(soul.indexOf("// fix72:"), soul.indexOf("function kX()"));
const plainStore = new Map();
const progressStorage = {
  getItem: k => plainStore.get(k) ?? null,
  setItem: (k, v) => plainStore.set(k, String(v)),
};
const saveKey = k => k;
const writeSaveJSON = (storage, key, json) => { storage.setItem(key, json); return json; };
const isProgressKey = k => /^ro-survivors\.(characters|account)\.v1$/.test(k);
const Zp = "ro-survivors.";
const { fix72Rich, fix72StampChars, fix71Mirror, fix71MergeChars } = new Function(
  "progressStorage", "saveKey", "writeSaveJSON", "isProgressKey", "Zp",
  `${block}; return { fix72Rich, fix72StampChars, fix71Mirror, fix71MergeChars };`,
)(progressStorage, saveKey, writeSaveJSON, isProgressKey, Zp);

const gear = (uid, cards) => ({ uid, itemId: 1803, quality: 5, refine: 4, ilvl: 90, cards, affixes: [{ value: 1 }] });
const slots = cardsPerSlot => Object.fromEntries(
  ["head_top", "head_mid", "head_low", "weapon", "shield", "armor", "garment", "shoes", "acc"]
    .map((slot, i) => [slot, gear(`${slot}-${i}`, cardsPerSlot ? [4001, 4002] : [null, null])]));

// Realistic old vs new: same level/job, same 9 slots, same stat pool total.
// Old = Asura build, empty sockets. New = combo build, full cards.
const oldBuild = { id: "nekopp", name: "Nekopp", level: 99, jobLevel: 100,
  stats: { str: 99, vit: 40, agi: 40, dex: 40, int: 20, luk: 19 }, spec: 2,
  talents: { asura: 50 }, equipped: slots(false) };
const newBuild = { id: "nekopp", name: "Nekopp", level: 99, jobLevel: 100,
  stats: { str: 99, vit: 55, agi: 52, dex: 52, int: 0, luk: 0 }, spec: 1,
  talents: { combo: 55 }, equipped: slots(true) };
const friend = { id: "sskk-char", name: "Friend", level: 99, jobLevel: 100,
  stats: { str: 80 }, spec: 0, talents: {}, equipped: slots(true) };

test("fix72 source: stamp, plain-wins-tie, diag badge, version", () => {
  assert.match(soul, /fix72StampChars\(e\)/);
  assert.match(soul, /fix71Mirror\(e,v,false\)/);
  assert.match(standalone, /syncDiag\("upload"/);
  assert.match(index, /ro-fix72-badge/);
  assert.match(index, /soul_linker-JI7_ZzFw\.js\?v=20261225fix72/);
  assert.match(index, /standalone-cloud-save\.js\?v=20261225fix72/);
});

test("richness counts inserted cards/talents (fix71 tied here)", () => {
  assert.ok(fix72Rich(newBuild) > fix72Rich(oldBuild));
});

test("full timeline: re-spec -> 20s checkpoint upload -> reload old doc -> town keeps new build", () => {
  // Town before re-spec: plain holds old build.
  plainStore.set("ro-survivors.characters.v1", JSON.stringify([oldBuild, friend]));
  // Panel re-spec writes through h1 acct branch -> mirror stamps plain.
  fix71Mirror("characters.v1", JSON.stringify([newBuild, friend]));
  const plain = JSON.parse(plainStore.get("ro-survivors.characters.v1"));
  const stamped = plain.find(c => c.id === "nekopp");
  assert.ok(stamped._syncAt > 0, "build change stamped");
  assert.equal(stamped.spec, 1);
  // Checkpoint upload after 20s: cloud saves table now holds stamped new build.
  const cloudSave = { data: { "ro-survivors.characters.v1": plain,
    "ro-survivors.account.v1": { kafra: 710826, cards: {}, inventory: [] } } };
  // Reload: account doc still old (doc sync missed/failed) -> zX restore merge.
  const restored = fix71MergeChars([structuredClone(oldBuild), structuredClone(friend)]);
  const afterDoc = restored.find(c => c.id === "nekopp");
  assert.equal(afterDoc.spec, 1, "old doc must not revert combo spec");
  assert.equal(afterDoc.stats.vit, 55);
  assert.deepEqual(afterDoc.equipped.weapon.cards, [4001, 4002]);
  // Standalone reconcile: local plain (new) vs cloud (new) keeps new;
  // and even if plain had been overwritten old, stamped cloud wins.
  const localOld = { format: "ro-survivors-save", version: 1, data: {
    "ro-survivors.characters.v1": [structuredClone(oldBuild)],
    "ro-survivors.account.v1": { kafra: 0, cards: {}, inventory: [] } } };
  const merged = mergeSaves(localOld, cloudSave);
  const nekopp = merged.data["ro-survivors.characters.v1"].find(c => c.id === "nekopp");
  assert.equal(nekopp.spec, 1, "stamped cloud build beats overwritten-old local");
  assert.equal(nekopp.stats.dex, 52);
  // Friend character untouched by all merges.
  const friendAfter = merged.data["ro-survivors.characters.v1"].find(c => c.id === "sskk-char");
  assert.deepEqual(friendAfter.stats, friend.stats);
});

test("fresh local re-spec still beats older stamped cloud", () => {
  const local = { format: "ro-survivors-save", version: 1, data: {
    "ro-survivors.characters.v1": [{ ...structuredClone(newBuild), _syncAt: 2000 }],
    "ro-survivors.account.v1": { kafra: 0, cards: {}, inventory: [] } } };
  const cloud = { data: { "ro-survivors.characters.v1": [{ ...structuredClone(oldBuild), _syncAt: 1000 }],
    "ro-survivors.account.v1": { kafra: 0, cards: {}, inventory: [] } } };
  const nekopp = mergeSaves(local, cloud).data["ro-survivors.characters.v1"][0];
  assert.equal(nekopp.spec, 1);
});

test("stamp only on build change, preserves stamp on identical rewrite", () => {
  plainStore.set("ro-survivors.characters.v1",
    JSON.stringify([{ ...structuredClone(newBuild), _syncAt: 12345 }]));
  const out = JSON.parse(fix72StampChars(JSON.stringify([structuredClone(newBuild)])));
  assert.equal(out[0]._syncAt, 12345);
});
