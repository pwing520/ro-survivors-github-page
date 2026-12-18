import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { validateSave, mergeCloudOnlyCharacters } from "../ro-survivors-frontend-2026-12-02/standalone-cloud-save.js";
import { describeGear, describeStack, payloadRows } from "../ro-survivors-frontend-2026-12-02/standalone-trade.js";
import { createWorldBoss } from "../server/world-boss.mjs";import { validWorldBossRequest } from "../ro-survivors-frontend-2026-12-02/standalone-world-boss-protocol.js";
const save = (characters, account = {}) => ({ data: {
  "ro-survivors.account.v1": { dust: 0, zeny: 0, materials: {}, cards: {}, jewels: {}, inventory: [], ...account },
  "ro-survivors.characters.v1": characters } });
test("cloud: new high-level character not restored", () => {
  const cloud = save([{ id: "smith", level: 80, jobLevel: 50, exp: 1e9, jobExp: 1e8 }]);
  const local = save([{ id: "smith", level: 80, jobLevel: 50, exp: 1e9, jobExp: 1e8 },
    { id: "new", level: 99, jobLevel: 70, exp: 9e11, jobExp: 9e10 }]);
  assert.deepEqual(validateSave(local, cloud, 0), []);
});
test("cloud: dust/inventory limits unchanged", () => {
  const cloud = save([]);
  assert.ok(validateSave(save([], { dust: 200_001 }), cloud, 0).length);
  assert.deepEqual(validateSave(save([], { dust: 200_000 }), cloud, 0), []);
  const inv = n => Array.from({ length: n }, (_, i) => ({ uid: String(i), itemId: 1 }));
  assert.ok(validateSave(save([], { inventory: inv(501) }), cloud, 0).length);
});
test("cloud: stale upload merges cloud-only characters", () => {
  const local = save([{ id: "smith" }]);
  const cloud = { data: { ...save([{ id: "smith" }, { id: "new" }]).data, "ro-survivors.run.v1.new": { stage: 3 } } };
  const merged = mergeCloudOnlyCharacters(local, cloud);
  assert.equal(merged.added, 1);
  assert.deepEqual(merged.save.data["ro-survivors.characters.v1"].map(c => c.id), ["smith", "new"]);
  assert.deepEqual(merged.save.data["ro-survivors.run.v1.new"], { stage: 3 });
  assert.equal(mergeCloudOnlyCharacters(merged.save, cloud), null);
});
test("world boss: Maya respawns immediately, previous settles", () => {
  let at = Date.parse("2026-12-17T12:00:00+08:00");
  const boss = createWorldBoss({ now: () => at, respawnSeconds: 0, firstPool: 1000 });
  const first = boss.view("anon:a", at);
  assert.equal(first.active, true); assert.ok(validWorldBossRequest({ key: "anon:a", name: "A", job: "knight", run: { id: "r1", eventId: first.event.id, seq: 1, points: 10, burrows: 0 } }));
at += 60_000;
    const report = boss.report({ key: "anon:a", name: "A", job: "knight", run: "r1", seq: 1, points: 1000 }, at);
  assert.equal(report.accepted, 1000);
  at += 1000;
  const next = boss.view("anon:a", at);
  assert.equal(next.active, true);
  assert.notEqual(next.event.id, first.event.id);
  assert.equal(next.previous.event.id, first.event.id);
  assert.equal(next.previous.event.result, "defeated");
  assert.equal(next.previous.me.pooled, 1000);
});
test("gm: gacha balls for self and broadcast", () => {
  const gm = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/standalone-gm.js", import.meta.url), "utf8");
  assert.match(gm, /25764.*白蛇扭蛋球/);
  assert.match(gm, /25761.*節慶扭蛋球/);
  assert.match(gm, /grantGachaSelect/);
  assert.match(gm, /gmSearch/);
});
test("trade tooltip describes gear and gacha", () => {
  const tip = describeGear({ itemId: 1234, quality: 4, tier: 2, refine: 7, ilvl: 80, affixes: [{ stat: "atk", value: 25 }], cards: [4003] });
  assert.match(tip, /品質：4/); assert.match(tip, /強化：\+7/);
  assert.match(tip, /攻擊 \+25/); assert.match(tip, /插卡：4003/);
  assert.match(describeStack("material", "25764", 3), /白蛇扭蛋球/);
  const rows = payloadRows({ materials: { 25764: 2 }, gearEntries: [{ itemId: 1234, quality: 1, tier: 1 }] });
  assert.ok(rows.every(row => row.tip));
});
