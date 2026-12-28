import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// fix88: Dogpp 詭計分支 (rogue branch 2, steal_coin) 同層未灰鎖.
// Root cause was NOT pair grouping: s1a1 扒手 (steal_coin.a, max2) and
// s1b1 貪婪打擊 (steal_coin.b, max3) share row1 + path stem, so WK pairs
// them. Dogpp was created via GM轉職 with gmSpecUnlock (three branches),
// and fix84 KK exempted three-branch selection from the pair lock, while
// main tooltip also exempted gmSpecUnlock. fix88: gm keeps three-branch
// budget/selection, but per-layer left/right lock applies to everyone.
// Already-invested nodes may continue (達令全滿 both sides / legacy saves
// not washed); an uninvested sibling grey-locks.
const soul = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js", import.meta.url), "utf8");
const main = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const index = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/index.html", import.meta.url), "utf8");
const cloud = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/standalone-cloud-save.js", import.meta.url), "utf8");

function extract(src, name) {
  const i = src.indexOf(`function ${name}(`);
  assert.ok(i >= 0, name);
  let depth = 0; const j = src.indexOf("{", i);
  for (let k = j; k < src.length; k++) {
    if (src[k] === "{") depth++;
    else if (src[k] === "}" && --depth === 0) return src.slice(i, k + 1);
  }
  throw new Error(name);
}

// Real generation (Oa): paths steal_coin.a/b, graffiti.a/b;
// rows s1 steps [1,3,6], s2 steps [4,6,7]; passives col2 rows [0,1,2,4,5,7,8].
const N = (key, row, col, maxRank, path) =>
  ({ id: `rogue.2.${key}`, job: "rogue", branch: 2, row, col, maxRank, ...(path ? { path } : {}) });
const nodes = [
  N("s1", 0, 0, 1), N("s2", 3, 3, 1),
  N("p0", 0, 2, 5), N("p1", 1, 2, 5), N("p2", 2, 2, 5), N("p3", 4, 2, 5),
  N("s1a1", 1, 0, 2, "steal_coin.a"), N("s1b1", 1, 1, 3, "steal_coin.b"),
  N("s1a2", 3, 0, 3, "steal_coin.a"), N("s1b2", 3, 1, 3, "steal_coin.b"),
  N("s1a3", 6, 0, 3, "steal_coin.a"), N("s1b3", 6, 1, 2, "steal_coin.b"),
  N("s1af", 9, 0, 1, "steal_coin.a"), N("s1bf", 9, 1, 1, "steal_coin.b"),
  N("s2a1", 4, 3, 3, "graffiti.a"), N("s2b1", 4, 4, 3, "graffiti.b"),
];
const byKey = Object.fromEntries(nodes.map(n => [n.id.split(".")[2], n]));
const Js = Object.fromEntries(nodes.map(n => [n.id, n]));
let budgetLeft = 99;
const api = new Function("$n", "OK", "gm", "Js", "JT", `
  ${extract(soul, "talentRowRequirement")}
  ${extract(soul, "e5")}
  ${extract(soul, "n5")}
  ${extract(soul, "o5")}
  ${extract(soul, "VK")}
  ${extract(soul, "UK")}
  ${extract(soul, "WK")}
  ${extract(soul, "s5")}
  ${extract(soul, "K1")}
  ${extract(soul, "KK")}
  ${extract(soul, "jQ")}
  ${extract(soul, "HQ")}
  return { talentRowRequirement, WK, K1, KK, jQ, HQ };
`)(
  () => ({ rank: 2 }),
  (job, lv, talents, nodeJob, unlock) => unlock ? 67 : budgetLeft,
  () => nodes, Js, 5,
);
const T = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [`rogue.2.${k}`, v]));
const can = (key, talents, sel = [0, 1, 2]) => api.KK(byKey[key], "rogue", 100, T(talents), sel);

test("fix88 Dogpp 詭計: 貪婪打擊1/3 grey-locks 扒手 even with gm three-branch", () => {
  budgetLeft = 99;
  const t = { s1: 1, p0: 5 }; // earlier-row total 6 >= row1 合計 5
  assert.equal(can("s1a1", t), true);
  assert.equal(can("s1b1", t), true); // unchosen: free either side
  const picked = { ...t, s1b1: 1 }; // reported failure state
  assert.equal(api.WK(byKey.s1a1, T(picked)), "steal_coin.b"); // pair grouping was correct
  assert.equal(api.K1(byKey.s1a1, T(picked)), false); // UI locked class
  assert.equal(can("s1a1", picked), false); // cannot click 扒手 to 1/2
  assert.equal(can("s1b1", picked), true); // same side continues
  assert.equal(can("s1a1", t), true); // refund to 0 reopens
  // mirror: 扒手 first locks 貪婪打擊
  assert.equal(can("s1b1", { ...t, s1a1: 1 }), false);
  // normal (non-gm) selection same lock
  assert.equal(can("s1a1", picked, [2, 0]), false);
});

test("fix88 詭計 next layer free choice; row 合計 gate kept", () => {
  const t = { s1: 1, p0: 5, p1: 5, p2: 5, s1b1: 3 }; // earlier total 19 >= row3 合計 15
  assert.equal(api.talentRowRequirement("rogue", 2, 3), 15);
  assert.equal(can("s1a2", t), true); // next layer may pick a
  assert.equal(can("s1b2", t), true);
  assert.equal(can("s1a2", { ...t, s1b2: 1 }), false);
  assert.equal(can("s1a1", { s1: 1, s1b1: 1 }), false); // 合計未到 + locked
  assert.match(main, /const required=talentRowRequirement\(s,l,E\).*class="tier/);
});

test("fix88 達令全滿/legacy both invested continue; save not washed", () => {
  budgetLeft = 0; // gm budget path still works via OK unlock
  const both = { s1: 1, p0: 5, s1a1: 1, s1b1: 1 };
  assert.equal(can("s1a1", both), true);
  assert.equal(can("s1b1", both), true);
  assert.equal(api.HQ(T({ ...both, s1a1: 2, s1b1: 3 })), true);
  assert.equal(api.jQ(byKey.s1b1, T({ ...both, s1b1: 3 })), true);
  // tooltip no longer gm-exempt; only invested node hides closed warning
  assert.match(main, /n=\(a\.talents\[e\.id\]\?\?0\)>0\?null:a5\(e,a\.talents\)/);
  assert.doesNotMatch(main, /n=a\.gmSpecUnlock\?null:a5/);
});

test("fix88 guild war 詭計 same-layer both invalid", async () => {
  const { validWarTalents } = await import("../ro-survivors-frontend-2026-12-02/standalone-guild-war-rules.js");
  const base = { "rogue.2.s1": 1, "rogue.2.p0": 5, "rogue.2.s1b1": 1 };
  assert.equal(validWarTalents("rogue", base, 2, "f"), true);
  assert.equal(validWarTalents("rogue", { ...base, "rogue.2.s1a1": 1 }, 2, "f"), false);
});

test("fix88 wiring version", () => {
  assert.match(index, /20261228fix88/);
  assert.match(index, /ro-fix88-badge/);
  assert.doesNotMatch(index, /fix84/);
  assert.match(cloud, /fix88 L:/);
});
