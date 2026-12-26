import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// fix83: friend retested fix82 and still could only go one line to the end
// (還是只能一條走到底). Root cause: revised fix82 kept a/b mutual
// exclusion (WK/s5 in KK, path-closed in UI), so after picking the right
// node 3/3 the left 0/3 stayed locked — exactly the screenshot. Friend's
// original ask was both sides unrestricted (兩邊都不要限制，隨便點).
// fix83 removes mutual exclusion entirely: WK always null, KK has no s5
// gate, UI has no path-closed lock, guild-war validation accepts both
// paths. Prereq chain (K1) stays free (自己選左右往下), but per 達令
// latest ruling the row gate is back: points spent in earlier rows must
// reach the row total (talentRowRequirement, tier band shows the total)
// before picking further down. Budget / chosen branch / maxRank still
// apply; gmSpecUnlock three-branch (達令全滿) unchanged.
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

// Screenshot scenario: top 1/1, right 3/3, left 0/3.
const left = { id: "left_node", job: "monk", branch: 1, row: 5, path: "combo.a", req: "right_node", req2: "top_node", maxRank: 3 };
const right = { id: "right_node", job: "monk", branch: 1, row: 5, path: "combo.b", req: "left_node", maxRank: 3 };
const talentsRight = { top_node: 1, right_node: 3 };
const talentsLeft = { top_node: 1, left_node: 3 };

let budgetLeft = 0;
let branchBefore = 0; // points spent in earlier rows of the branch
const api = new Function("$n", "OK", "e5", "n5", "gm", "Js", "JT", `
  ${extract(soul, "talentRowRequirement")}
  ${extract(soul, "o5")}
  ${extract(soul, "VK")}
  ${extract(soul, "K1")}
  ${extract(soul, "UK")}
  ${extract(soul, "WK")}
  ${extract(soul, "s5")}
  ${extract(soul, "KK")}
  ${extract(soul, "jQ")}
  return { talentRowRequirement, o5, K1, WK, s5, KK, jQ };
`)(
  () => ({ rank: 2 }),
  (job, lv, talents, nodeJob, unlock) => unlock ? 67 : budgetLeft,
  () => branchBefore, () => 0, () => [left, right],
  { right_node: { maxRank: 3 }, top_node: { maxRank: 1 } }, 5,
);

test("fix83 friend screenshot: right 3/3 no longer locks left 0/3", () => {
  budgetLeft = 5; branchBefore = 30; // row 5 total is 25, already reached
  assert.equal(api.WK(left, talentsRight), null);
  assert.equal(api.s5(left, talentsRight), true);
  assert.equal(api.KK(left, "monk", 100, talentsRight, [1, 2]), true);
  // and the mirror: left chosen, right still pickable
  assert.equal(api.KK(right, "monk", 100, talentsLeft, [1, 2]), true);
  // both sides invested at once, keep adding either side
  assert.equal(api.KK(left, "monk", 100, { top_node: 1, right_node: 3, left_node: 1 }, [1, 2]), true);
  assert.equal(api.KK(right, "monk", 100, { top_node: 1, left_node: 3, right_node: 1 }, [1, 2]), true);
});

test("fix83 row gate back: earlier-row total reached before going down", () => {
  budgetLeft = 5;
  assert.equal(api.talentRowRequirement("monk", 1, 0), 0);
  assert.equal(api.talentRowRequirement("monk", 1, 5), 25);
  assert.equal(api.talentRowRequirement("knight", 0, 1), 2);
  assert.equal(api.talentRowRequirement("knight", 0, 4), 19);
  assert.equal(api.talentRowRequirement("crusader", 0, 4), 19);
  branchBefore = 0; // deep node blocked until earlier rows reach the total
  assert.equal(api.KK({ ...left, row: 9 }, "monk", 100, {}, [1, 2]), false);
  assert.equal(api.KK(left, "monk", 100, {}, [1, 2]), false);
  branchBefore = 25; // total reached: either side, no prereq max needed
  assert.equal(api.KK(left, "monk", 100, {}, [1, 2]), true);
  assert.equal(api.KK(right, "monk", 100, {}, [1, 2]), true);
  assert.equal(api.K1(left, {}), true);
  // refund freely even with the other side invested
  assert.equal(api.jQ({ id: "right_node", job: "monk", branch: 1 }, { ...talentsRight, left_node: 3 }), true);
});

test("fix83 limits kept: budget, maxRank, unchosen branch; GM full kept", () => {
  budgetLeft = 0; branchBefore = 30;
  assert.equal(api.KK(left, "monk", 100, talentsRight, [1, 2]), false); // budget spent
  budgetLeft = 5;
  assert.equal(api.KK({ ...left, branch: 0 }, "monk", 100, {}, [1, 2]), false); // unchosen branch
  assert.equal(api.KK(left, "monk", 100, talentsLeft, [1, 2]), false); // maxed
  // 達令 gmSpecUnlock three-branch both paths maxed stays investable
  budgetLeft = 0;
  assert.equal(api.KK(left, "monk", 100, talentsRight, [0, 1, 2]), true);
  assert.match(main, /if \(character\.gmSpecUnlock\) return 3/);
  assert.match(soul, /function HQ\(t\)\{return Object\.keys\(t\)\.every\(e=>\{const a=Js\[e\];return!!a&&o5\(a,t\)&&K1\(a,t\)\}\)\}/);
});

test("fix83 guild war validation: both paths valid, row total enforced", async () => {
  const { validWarTalents } = await import("../ro-survivors-frontend-2026-12-02/standalone-guild-war-rules.js");
  // knight branch0 row1 a/b pair needs 2 points in earlier rows
  const pair = { "knight.0.s1a1": 1, "knight.0.s1b1": 1 };
  assert.equal(validWarTalents("knight", pair, 0, "m"), false); // total not reached
  assert.equal(validWarTalents("knight", { "knight.0.s1": 1, "knight.0.p0": 1, ...pair }, 0, "m"), true);
});

test("fix83 wiring: no path-closed UI/tooltip, wiki, version", () => {
  assert.doesNotMatch(main, /path-closed/);
  assert.match(main, /n=null,o=s\?/);
  assert.doesNotMatch(main, /Requiere \{talent\} al máximo/);
  assert.match(wiki, /同一技能的左右路線都能點，不互斥、不需先點滿前置；但照規矩，前幾層累計點數到了才能往下點/);
  assert.match(main, /const required=talentRowRequirement\(s,l,E\).*class="tier/); // 合計 tier band back
  assert.match(main, /Requiere \{n\} puntos en \{branch\}/);
  assert.match(index, /20261226fix83/);
  assert.match(index, /ro-fix83-badge/);
  assert.doesNotMatch(index, /fix82/);
  assert.match(cloud, /fix83 L:/);
});
