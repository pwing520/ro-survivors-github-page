import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// fix82 (revised): a/b left/right paths of one skill stay mutually exclusive
// for normal players — pick either side freely, but only one side. No
// straight-line lock: prerequisite-maxed chain (K1) and earlier-row points
// gate (talentRowRequirement) stay free. Point budget and chosen branches
// still apply; gmSpecUnlock three-branch (達令專屬) is exempt from the
// mutual exclusion so already-maxed both-path builds keep working.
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

// Screenshot scenario nodes: top 1/1, right 3/3, left 0/3.
const left = { id: "left_node", job: "monk", branch: 1, row: 5, path: "combo.a", req: "right_node", req2: "top_node", maxRank: 3 };
const right = { id: "right_node", job: "monk", branch: 1, row: 5, path: "combo.b", req: "left_node", maxRank: 3 };
const talentsRight = { top_node: 1, right_node: 3 };
const talentsLeft = { top_node: 1, left_node: 3 };

let budgetLeft = 0;
const api = new Function("$n", "OK", "e5", "n5", "gm", "Js", `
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
  () => 0, () => 0, () => [left, right],
  { right_node: { maxRank: 3 }, top_node: { maxRank: 1 } },
);

test("fix82 friend: either side freely pickable, no prereq/row lock", () => {
  budgetLeft = 5;
  // neither side chosen: deep row, prereq not invested at all — both clickable
  assert.equal(api.KK({ ...left, row: 9 }, "monk", 100, {}, [1, 2]), true);
  assert.equal(api.KK({ ...right, row: 9 }, "monk", 100, {}, [1, 2]), true);
  assert.equal(api.talentRowRequirement("knight", 0, 4), 0);
  assert.equal(api.talentRowRequirement("monk", 1, 9), 0);
  assert.equal(api.K1(left, {}), true);
  assert.equal(api.WK(left, {}), null);
  assert.equal(api.WK(right, {}), null);
});

test("fix82 friend: only one side — chosen side locks the other", () => {
  budgetLeft = 5;
  // right chosen (screenshot): left locked, WK reports closed path
  assert.equal(api.KK(left, "monk", 100, talentsRight, [1, 2]), false);
  assert.equal(api.WK(left, talentsRight), "combo.b");
  assert.equal(api.s5(left, talentsRight), false);
  // left chosen: right locked
  assert.equal(api.KK(right, "monk", 100, talentsLeft, [1, 2]), false);
  assert.equal(api.WK(right, talentsLeft), "combo.a");
  // same side can keep investing
  assert.equal(api.KK(right, "monk", 100, { top_node: 1, right_node: 1 }, [1, 2]), true);
  // refund chosen side freely; once back to 0 the other side unlocks
  assert.equal(api.jQ({ id: "right_node", job: "monk", branch: 1 }, talentsRight), true);
  assert.equal(api.KK(left, "monk", 100, { top_node: 1 }, [1, 2]), true);
});

test("fix82 limits kept: budget, maxRank, unchosen branch; GM 3-branch exempt", () => {
  budgetLeft = 0;
  assert.equal(api.KK(right, "monk", 100, { top_node: 1, right_node: 1 }, [1, 2]), false); // budget spent
  budgetLeft = 5;
  assert.equal(api.KK({ ...left, branch: 0 }, "monk", 100, {}, [1, 2]), false); // unchosen branch
  assert.equal(api.KK(left, "monk", 100, talentsLeft, [1, 2]), false); // maxed
  // 達令 gmSpecUnlock three-branch: both paths maxed stays investable/kept
  budgetLeft = 0;
  assert.equal(api.KK(left, "monk", 100, talentsRight, [0, 1, 2]), true);
  assert.equal(api.KK(right, "monk", 100, talentsLeft, [0, 1, 2]), true);
  assert.match(main, /if \(character\.gmSpecUnlock\) return 3/);
  // load-time validation HQ must not wash existing both-path saves
  assert.match(soul, /function HQ\(t\)\{return Object\.keys\(t\)\.every\(e=>\{const a=Js\[e\];return!!a&&o5\(a,t\)&&K1\(a,t\)\}\)\}/);
});

test("fix82 guild war validation: one path valid, both paths invalid", async () => {
  const { validWarTalents, WAR_TALENTS, WAR_JOBS } = await import("../ro-survivors-frontend-2026-12-02/standalone-guild-war-rules.js");
  const groups = new Map();
  for (const [id, t] of Object.entries(WAR_TALENTS)) {
    if (!t.path || !WAR_JOBS[t.job]?.base) continue;
    const g = `${t.job}.${t.branch}.${t.path.slice(0, t.path.lastIndexOf("."))}`;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push([id, t]);
  }
  const pair = [...groups.values()].find(v => new Set(v.map(([, t]) => t.path)).size >= 2);
  assert.ok(pair, "a/b path pair exists");
  const [a, b] = [pair[0], pair.find(([, t]) => t.path !== pair[0][1].path)];
  // single side valid even without prereq/row points (no straight-line lock)
  assert.equal(validWarTalents(a[1].job, { [a[0]]: 1 }, a[1].branch, a[1].gender ?? "m"), true);
  assert.equal(validWarTalents(b[1].job, { [b[0]]: 1 }, b[1].branch, b[1].gender ?? "m"), true);
  // both sides together invalid (mutual exclusion kept)
  assert.equal(validWarTalents(a[1].job, { [a[0]]: 1, [b[0]]: 1 }, a[1].branch, a[1].gender ?? "m"), false);
});

test("fix82 wiring: path-closed visual + tooltip, GM exempt, wiki, version", () => {
  assert.doesNotMatch(main, /Requiere \{talent\} al máximo/);
  assert.match(main, /E>0&&required>0\?`<div class="tier/);
  assert.match(main, /parents:\[\]/);
  // opposite path shows locked/path-closed, gmSpecUnlock exempt in UI + tooltip
  assert.match(main, /E===0&&!a\.gmSpecUnlock&&a5\(M,a\.talents\)\?\$\.push\("locked","path-closed"\)/);
  assert.match(main, /n=a\.gmSpecUnlock\?null:a5\(e,a\.talents\)/);
  assert.match(wiki, /同一技能的左右路線只能擇一，但可自由挑左邊或右邊，不需先點滿前置、各層也不鎖/);
  assert.match(index, /20261226fix82/);
  assert.match(index, /ro-fix82-badge/);
  assert.match(cloud, /fix82 L:/);
});
