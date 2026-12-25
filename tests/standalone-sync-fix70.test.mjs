import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reconcileProgress } from "../ro-survivors-frontend-2026-12-02/cloud-save-sync.js";
globalThis.window = { addEventListener() {} };
globalThis.document = { getElementById: () => null, body: { classList: { contains: () => false } },
  createElement: () => ({ style: {}, append() {}, addEventListener() {} }) };
globalThis.location = { search: "" };
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { mergeSaves, hashSave } = await import("../ro-survivors-frontend-2026-12-02/standalone-cloud-save.js");

const save = (characters, account = {}) => ({ format: "ro-survivors-save", version: 1, data: {
  "ro-survivors.account.v1": { kafra: 710826, dust: 2500, cards: {}, inventory: [], ...account },
  "ro-survivors.characters.v1": characters } });
// Nekopp after town re-spec (GS34569) vs old cloud build (GS31774, empty sockets)
const nekoppNew = { id: "nekopp", name: "Nekopp", stats: { str: 99, vit: 55, agi: 52, dex: 52 },
  spec: "combo", talents: { combo: 55 },
  equipped: { weapon: { uid: "fist", cards: [4001, 4002] }, armor: { uid: "armor", cards: [4003] } } };
const nekoppOld = { id: "nekopp", name: "Nekopp", stats: { str: 50 }, spec: "asura",
  equipped: { weapon: { uid: "fist", cards: [null, null] }, armor: { uid: "armor", cards: [null] } } };

test("fix70 scenario: standalone uploaded new build, reload, official base mismatch must not restore old", () => {
  // Official mirror (ro_cloud_saves) still holds old build; local base was
  // never updated by the standalone/GM writes, so revision+digest mismatch.
  const decision = reconcileProgress({
    owner: "darling", base: { owner: "darling", revision: "r-old", digest: "old-digest" },
    local: "new-digest", cloud: { revision: "r-old", digest: "old-digest" },
    hasLocal: true, localCharacters: 2 });
  assert.equal(decision, "upload"); // mirror local up, never restore old build
});

test("fix70: fresh device with no characters still restores cloud", () => {
  const decision = reconcileProgress({
    owner: "darling", base: null, local: "empty",
    cloud: { revision: "r1", digest: "saved" }, hasLocal: false, localCharacters: 0 });
  assert.equal(decision, "restore");
});

test("fix70: merge keeps re-spec stats/spec/socketed cards over old cloud", () => {
  const merged = mergeSaves(save([nekoppNew]), { data: save([nekoppOld]).data });
  const nekopp = merged.data["ro-survivors.characters.v1"][0];
  assert.deepEqual(nekopp.stats, { str: 99, vit: 55, agi: 52, dex: 52 });
  assert.equal(nekopp.spec, "combo");
  assert.deepEqual(nekopp.equipped.weapon.cards, [4001, 4002]);
  assert.notEqual(hashSave(merged), hashSave(save([nekoppOld])));
});

test("fix70: upload readback verify + no wholesale cloud restore in standalone reconcile", () => {
  const src = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/standalone-cloud-save.js", import.meta.url), "utf8");
  assert.match(src, /fix70: read back and verify/);
  assert.match(src, /hashSave\(readback\.data\) !== hashSave\(saveToUpload\)/);
  assert.doesNotMatch(src, /cloudChanged && !localChanged\) \{\s*if \(!isEmptySave\(localSave\)\) backupLocal\(\);\s*applySave\(cloud\.data\)/);
  const index = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/index.html", import.meta.url), "utf8");
  assert.match(index, /standalone-cloud-save\.js\?v=20261225fix70/);
  assert.match(index, /cloud-save\.js\?v=20261225fix70/);
});
