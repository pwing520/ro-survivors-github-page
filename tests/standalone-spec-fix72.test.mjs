import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// fix72: three-branch full unlock only for GM-flagged character.
const main = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js", import.meta.url), "utf8");
const soul = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/build/soul_linker-JI7_ZzFw.js", import.meta.url), "utf8");
const gm = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/standalone-gm.js", import.meta.url), "utf8");
const index = readFileSync(new URL("../ro-survivors-frontend-2026-12-02/index.html", import.meta.url), "utf8");

test("sources carry fix72 hooks", () => {
  assert.match(main, /character\.gmSpecUnlock\) return 3/);
  assert.match(main, /character\.tertiarySpec/);
  assert.match(main, /o\.sp3=a\.tertiarySpec/);
  assert.match(soul, /const fix73=Array\.isArray\(s\)&&s\.length>=3/);
  assert.match(gm, /c\.gmSpecUnlock = true/);
  assert.match(index, /ro-fix74-badge/);
  assert.match(index, /standalone-gm\.js\?v=20261225fix74/);
});

// Extract real limit/chosen/HI from bundle with stubs.
function extract(name) {
  const i = main.indexOf(`function ${name}(`);
  assert.ok(i >= 0, name);
  let depth = 0, j = main.indexOf("{", i);
  for (let k = j; k < main.length; k++) {
    if (main[k] === "{") depth++;
    else if (main[k] === "}" && --depth === 0) return main.slice(i, k + 1);
  }
  throw new Error(name);
}
const It = {
  combo: { id: "combo", job: "monk", branch: 1 },
  asura: { id: "asura", job: "monk", branch: 2 },
  qi: { id: "qi", job: "monk", branch: 0 },
};
const factory = new Function("It", `
  const _e = job => ({ rank: 2 });
  const isStandaloneGame = () => true;
  const hasGlastAdvancement = c => !!c.advancedJob;
  const activeAdvancedTalents = () => new Set();
  const zI = () => new Set();
  ${extract("validSpecialization")}
  ${extract("specializationLimit")}
  ${extract("chosenSpecializations")}
  ${extract("HI")}
  return { specializationLimit, chosenSpecializations, HI };
`);
const { specializationLimit, chosenSpecializations, HI } = factory(It);

test("GM-flagged Nekopp keeps three branches and talents on load", () => {
  const nekopp = { job: "monk", advancedJob: "champion", gmSpecUnlock: true, spec: 1, secondarySpec: 2, tertiarySpec: 0, talents: { combo: 5, asura: 5, qi: 5 } };
  assert.equal(specializationLimit(nekopp), 3);
  assert.deepEqual(chosenSpecializations(nekopp), [1, 2, 0]);
  HI(nekopp);
  assert.deepEqual(nekopp.talents, { combo: 5, asura: 5, qi: 5 });
  assert.equal(nekopp.tertiarySpec, 0);
});

test("friend character unchanged: unchosen branch talents still cleaned", () => {
  const friend = { job: "monk", advancedJob: "champion", spec: 1, secondarySpec: 2, tertiarySpec: 0, talents: { combo: 5, asura: 5, qi: 5 } };
  assert.equal(specializationLimit(friend), 2);
  HI(friend);
  assert.deepEqual(friend.talents, { combo: 5, asura: 5 });
  assert.equal(friend.tertiarySpec, undefined);
  const plain = { job: "monk", spec: 1, talents: { combo: 5, qi: 5 } };
  assert.equal(specializationLimit(plain), 1);
  HI(plain);
  assert.deepEqual(plain.talents, { combo: 5 });
});
