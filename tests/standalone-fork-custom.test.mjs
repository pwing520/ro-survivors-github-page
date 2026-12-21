import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mergeCloudOnlyCharacters } from "../ro-survivors-frontend-2026-12-02/standalone-cloud-save.js";
import { describeGear, describeStack, payloadRows } from "../ro-survivors-frontend-2026-12-02/standalone-trade.js";
import { createWorldBoss } from "../server/world-boss.mjs";import { validWorldBossRequest } from "../ro-survivors-frontend-2026-12-02/standalone-world-boss-protocol.js";
const save = (characters, account = {}) => ({ data: {
  "ro-survivors.account.v1": { dust: 0, zeny: 0, materials: {}, cards: {}, jewels: {}, inventory: [], ...account },
  "ro-survivors.characters.v1": characters } });
test("cloud: no anti-modification comparison, upstream-style panel", () => {
  const src = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/standalone-cloud-save.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /validateSave|GAIN_LIMITS|FIRST_UPLOAD_CAPS|quarantine|grantAllowance/);
  assert.doesNotMatch(src, /存檔數值異常|偵測到本機/);
  for (const label of ["已登入", "存檔", "設定", "更改密碼", "設定玩家ID", "好友", "雲端歷史備份", "雲端備份時間", "自動同步狀態", "登出", "重新整理", "還原雲端備份", "備份這台裝置"]) assert.match(src, new RegExp(label));
});
test("fork custom modules use progressStorage for progress keys", () => {
  for (const name of ["standalone-daily.js", "standalone-trade.js", "standalone-grants.js", "standalone-cloud-save.js", "standalone-gm.js", "standalone-leaderboard.js"]) {
    const src = readFileSync(new URL(`../ro-survivors-frontend-2026-12-02/${name}`, import.meta.url), "utf8");
    assert.match(src, /progressStorage/);
    assert.doesNotMatch(src, /localStorage\.(getItem|setItem)\(accountKey/);
  }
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
  const boss = createWorldBoss({ now: () => at, respawnSeconds: 0, firstPool: 100 });
  const first = boss.view("anon:a", at);
  assert.equal(first.active, true); assert.ok(validWorldBossRequest({ kind: "anon", id: "abcdefghijklmnop", name: "A", job: "knight", run: "run-0001", eventId: first.event.id, seq: 1, points: 10, burrows: 0 }));
at += 60_000;
    const report = boss.report({ key: "anon:a", name: "A", job: "knight", run: "run-0001", seq: 1, points: 100000 }, at);
  assert.ok(report.accepted > 0);
  at += 1000;
  const next = boss.view("anon:a", at);
  assert.equal(next.active, true);
  assert.notEqual(next.event.id, first.event.id);
  assert.equal(next.previous.event.id, first.event.id);
  assert.equal(next.previous.event.result, "defeated");
  assert.ok(next.previous.me.pooled > 0);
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
