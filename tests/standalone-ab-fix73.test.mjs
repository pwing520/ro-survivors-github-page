import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// fix73: a/b path mutual exclusion removed for everyone; budget and branch
// limits unchanged (friend 100 points / 2 specs, GM-flagged 3 specs full).
const main = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const soul = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js", import.meta.url), "utf8");
const index = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/index.html", import.meta.url), "utf8");

test("fix73 sources: no a/b gate, no path-closed visual, badge fix73", () => {
  assert.match(soul, /const fix73=Array\.isArray\(s\)&&s\.length>=3/);
  assert.doesNotMatch(soul, /\(fix7[23]\|\|s5\(t,o\)\)/);
  assert.doesNotMatch(main, /path-closed/);
  assert.match(index, /ro-fix74-badge/);
  assert.match(index, /20261225fix74/);
});

// Extract real KK from soul_linker with stubs.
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
let budgetLeft = 0;
const KK = new Function("UK", "OK", "o5", "K1", `${extract(soul, "KK")}; return KK;`)(
  (node, sel) => !sel || sel.includes(node.branch),
  () => budgetLeft,
  () => true,
  () => true,
);
const nodeB = { id: "combo_b", job: "monk", branch: 1, path: "combo.b", maxRank: 3 };
const talentsA = { combo_a: 3 }; // a path already maxed

test("friend: a/b both clickable, budget still caps at Job points", () => {
  budgetLeft = 5;
  assert.equal(KK(nodeB, "monk", 100, talentsA, [1, 2]), true);
  budgetLeft = 0; // 100 points spent
  assert.equal(KK(nodeB, "monk", 100, talentsA, [1, 2]), false);
  // unchosen branch still locked for friend
  budgetLeft = 5;
  assert.equal(KK({ ...nodeB, branch: 0 }, "monk", 100, talentsA, [1, 2]), false);
});

test("GM three-branch: budget bypass keeps ~167 full build clickable", () => {
  budgetLeft = 0;
  assert.equal(KK(nodeB, "monk", 100, talentsA, [1, 2, 0]), true);
});
