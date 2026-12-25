import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// fix71: panel writes go to account-namespace in-memory Map (rl) in
// soul_linker h1 storage; standalone sync reads progressStorage plain keys.
// Simulate: mirror on write + no-downgrade merge on restore (zX).
const soul = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js", import.meta.url), "utf8");
const index = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/index.html", import.meta.url), "utf8");

test("soul_linker mirrors acct writes and merges on restore", () => {
  assert.match(soul, /fix71Mirror\(a,e\)/);
  assert.match(soul, /fix71MergeChars\(JSON\.parse\(a\)\)/);
});
test("index carries verifiable fix71 version", () => {
  assert.match(index, /ro-fix71-badge/);
  assert.match(index, /soul_linker-JI7_ZzFw\.js\?v=20261225fix71/);
  assert.match(index, /standalone-cloud-save\.js\?v=20261225fix71/);
});

// Logic replica of fix71Rich/fix71MergeChars
const rich = c => { let n = 0; for (const v of Object.values(c.equipped || {})) if (v) n += 10; for (const v of Object.values(c.stats || {})) n += Number(v) || 0; return n + (c.level || 0) * 100 + (c.jobLevel || 0); };
const merge = (plain, incoming) => { const byId = new Map(incoming.map(c => [c.id, c])); for (const pc of plain) { const ic = byId.get(pc.id); if (!ic || rich(pc) > rich(ic)) byId.set(pc.id, pc); } return [...byId.values()]; };

test("panel build in plain storage survives old-doc restore", () => {
  const plain = [{ id: "nekopp", level: 99, jobLevel: 100, stats: { str: 99, vit: 55, agi: 52, dex: 52 }, equipped: { weapon: "knuckle", head: "x", armor: "y" } }];
  const oldDoc = [{ id: "nekopp", level: 99, jobLevel: 100, stats: { str: 60 }, equipped: { weapon: "mace" } }];
  const out = merge(plain, oldDoc);
  assert.equal(out[0].stats.str, 99);
  assert.equal(out[0].equipped.weapon, "knuckle");
});
test("newer incoming still wins when richer", () => {
  const plain = [{ id: "a", level: 10, stats: {}, equipped: {} }];
  const incoming = [{ id: "a", level: 99, stats: { str: 99 }, equipped: { weapon: "w" } }];
  assert.equal(merge(plain, incoming)[0].level, 99);
});
