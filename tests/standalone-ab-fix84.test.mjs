import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// fix84: 達令截圖定案 — 每層左右擇一，下一層自由再選，只能選一邊，
// 以此類推。fix83 both-sides was wrong; original whole-path exclusion
// (一條走到底) was also wrong. Pair = same job/branch/row + same skill
// path stem, opposite a/b (s1a1 vs s1b1, s1a2 vs s1b2, ...). Row-total
// gate (點數合計到了才能往下) and tier 合計 display stay. gmSpecUnlock
// (達令全滿) exempt. Legacy both-side saves not washed (HQ/jQ pair-free).
const soul = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js", import.meta.url), "utf8");
const main = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const index = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/index.html", import.meta.url), "utf8");
const cloud = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/standalone-cloud-save.js", import.meta.url), "utf8");
const wiki = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/standalone-wiki-library.js", import.meta.url), "utf8");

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

// Dogpp 神行太保 (rogue branch 0 背刺與潛擊) real node layout.
const N = (key, row, col, maxRank, path) =>
  ({ id: `rogue.0.${key}`, job: "rogue", branch: 0, row, col, maxRank, ...(path ? { path } : {}) });
const nodes = [
  N("s1", 0, 0, 1), N("p0", 0, 2, 5), N("p1", 1, 2, 5), N("p2", 2, 2, 5),
  N("s1a1", 1, 0, 3, "back_stab.a"), N("s1b1", 1, 1, 3, "back_stab.b"),
  N("s1a2", 3, 0, 3, "back_stab.a"), N("s1b2", 3, 1, 3, "back_stab.b"),
  N("s1a3", 6, 0, 2, "back_stab.a"), N("s1b3", 6, 1, 3, "back_stab.b"),
  N("s1af", 9, 0, 1, "back_stab.a"), N("s1bf", 9, 1, 1, "back_stab.b"),
  N("p3", 4, 2, 5), N("p4", 5, 2, 5), N("s2", 3, 3, 1),
  N("s2a1", 4, 3, 3, "raid.a"), N("s2b1", 4, 4, 3, "raid.b"),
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
  return { talentRowRequirement, o5, WK, K1, KK, jQ, HQ };
`)(
  () => ({ rank: 2 }),
  (job, lv, talents, nodeJob, unlock) => unlock ? 67 : budgetLeft,
  () => nodes, Js, 5,
);
const T = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [`rogue.0.${k}`, v]));
const can = (key, talents, sel = [0, 1]) => api.KK(byKey[key], "rogue", 100, T(talents), sel);

test("fix84 Dogpp: layer1 pick left locks right, same side continues", () => {
  budgetLeft = 99;
  const t = { s1: 1, p0: 5 }; // earlier rows total 6 >= row1 合計 5
  assert.equal(can("s1a1", t), true);
  assert.equal(can("s1b1", t), true); // not chosen yet: free either side
  const left = { ...t, s1a1: 3 }; // screenshot 3/3, other side 0/3 X
  assert.equal(api.WK(byKey.s1b1, T(left)), "back_stab.a");
  assert.equal(api.K1(byKey.s1b1, T(left)), false); // UI locked
  assert.equal(can("s1b1", left), false);
  assert.equal(can("s1a1", { ...t, s1a1: 1 }), true); // same side keeps going
  // refund left to 0 reopens right
  assert.equal(can("s1b1", t), true);
});

test("fix84 Dogpp: next layer free choice again, only one side there", () => {
  // layer1 chose a; reach row3 合計 15 with passives, layer2 may pick b
  const t = { s1: 1, p0: 5, p1: 5, p2: 5, s1a1: 3 };
  assert.equal(can("s1a2", t), true);
  assert.equal(can("s1b2", t), true); // fresh choice, not 一條走到底
  const pickedB = { ...t, s1b2: 2 };
  assert.equal(can("s1a2", pickedB), false); // this layer now locked to b
  assert.equal(can("s1b2", pickedB), true);
  assert.equal(can("s1b1", pickedB), false); // layer1 still locked to a
  // layer3 (row6, 合計30): free again once total reached
  const deep = { ...pickedB, s2: 1, s2a1: 3, p0: 5 };
  const deepTotal = { s1: 1, p0: 5, p1: 5, p2: 5, p3: 5, p4: 5, s1a1: 3, s1b2: 3, s2: 1, s2a1: 3 }; // earlier-row total 36 >= 30
  assert.equal(can("s1a3", deepTotal), true);
  assert.equal(can("s1b3", deepTotal), true);
  assert.equal(can("s1a3", { ...deepTotal, s1b3: 3 }), false); // screenshot lower X
  assert.equal(can("s2b1", deepTotal), false); // s2 layer chose a
  void deep;
});

test("fix84 row gate + 合計: total not reached blocks going down", () => {
  assert.equal(api.talentRowRequirement("rogue", 0, 1), 5);
  assert.equal(api.talentRowRequirement("rogue", 0, 3), 15);
  assert.equal(api.talentRowRequirement("rogue", 0, 6), 30);
  assert.equal(can("s1a1", { s1: 1 }), false); // earlier total 1 < 5
  assert.equal(can("s1a2", { s1: 1, p0: 5, s1a1: 3 }), false); // 9 < 15
  assert.match(main, /const required=talentRowRequirement\(s,l,E\).*class="tier/);
  assert.match(main, /Requiere \{n\} puntos en \{branch\}/);
});

test("fix84 limits kept; 達令全滿 exempt; legacy save not washed", () => {
  budgetLeft = 0;
  assert.equal(can("s1b1", { s1: 1, p0: 5 }), false); // budget
  budgetLeft = 99;
  assert.equal(can("s1a1", { s1: 1, p0: 5 }, [1, 2]), false); // unchosen branch
  // gmSpecUnlock three-branch: both sides maxed still investable
  budgetLeft = 0;
  assert.equal(can("s1b1", { s1: 1, p0: 5, s1a1: 3 }, [0, 1, 2]), true);
  assert.match(main, /n=a\.gmSpecUnlock\?null:a5\(e,a\.talents\)/); // tooltip exempt
  // legacy fix83 both-side save: HQ valid, refund allowed
  const both = T({ s1: 1, p0: 5, s1a1: 3, s1b1: 3 });
  assert.equal(api.HQ(both), true);
  assert.equal(api.jQ(byKey.s1b1, both), true);
});

test("fix84 guild war: per-layer pair enforced, next layer free", async () => {
  const { validWarTalents } = await import("../ro-survivors-frontend-2026-12-02/standalone-guild-war-rules.js");
  const base = { "rogue.0.s1": 1, "rogue.0.p0": 5, "rogue.0.p1": 5, "rogue.0.p2": 5, "rogue.0.s1a1": 3 };
  assert.equal(validWarTalents("rogue", { ...base, "rogue.0.s1b2": 3 }, 0, "f"), true); // next layer b ok
  assert.equal(validWarTalents("rogue", { ...base, "rogue.0.s1b1": 1 }, 0, "f"), false); // same layer both
  assert.equal(validWarTalents("rogue", { "rogue.0.s1": 1, "rogue.0.s1a1": 1 }, 0, "f"), false); // 合計未到
});

test("fix84 wiring: wiki + version", () => {
  assert.match(wiki, /同一技能每一層的左右路線只能選一邊，下一層可再自由選左或右/);
  assert.match(index, /20261226fix84/);
  assert.match(index, /ro-fix84-badge/);
  assert.doesNotMatch(index, /fix83/);
  assert.match(cloud, /fix84 L:/);
});
