import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const main = readFileSync(new URL("build/main-B5fPZH1M.js", root), "utf8");
const soul = readFileSync(new URL("build/soul_linker-JI7_ZzFw.js", root), "utf8");
const gm = readFileSync(new URL("standalone-gm.js", root), "utf8");
const standalone = readFileSync(new URL("standalone-cloud-save.js", root), "utf8");
const index = readFileSync(new URL("index.html", root), "utf8");

test("fix75 chosen auto-fills branches from gmSpecUnlock flag alone", () => {
  assert.match(main, /if \(character\.gmSpecUnlock\) for \(const b of \[0, 1, 2\]\)/);
  // simulate: Nekopp spec=1 連擊, secondary lost in sync
  const chosen = (c) => { const ch=[c.spec]; for (const e of [c.secondarySpec,c.tertiarySpec]) if (ch.length<3 && [0,1,2].includes(e) && !ch.includes(e)) ch.push(e);
    if (c.gmSpecUnlock) for (const b of [0,1,2]) if (ch.length<3 && !ch.includes(b)) ch.push(b); return ch; };
  assert.deepEqual(chosen({spec:1, gmSpecUnlock:true}), [1,0,2]); // 連擊+氣彈+阿修羅
  assert.deepEqual(chosen({spec:1}), [1]); // friend unchanged
});

test("fix75 GM unlock stamps _syncAt and writes spec/secondary/tertiary", () => {
  assert.match(gm, /c\._syncAt = Date\.now\(\)/);
  assert.match(gm, /c\.secondarySpec = \[0,1,2\]\.find/);
  assert.match(gm, /c\.tertiarySpec = \[0,1,2\]\.find/);
  assert.match(gm, /localStorage\.setItem\(charactersKey/);
});

test("fix75 merges preserve gmSpecUnlock and refill branches", () => {
  assert.match(standalone, /c\.gmSpecUnlock \|\| other\.gmSpecUnlock/);
  assert.match(soul, /pc\.gmSpecUnlock\|\|ic\.gmSpecUnlock/);
});

test("fix75 budget unlocks when selection length 3 (flag-filled)", () => {
  assert.match(soul, /const fix73=Array\.isArray\(s\)&&s\.length>=3/);
  assert.match(index, /20261226fix75/);
  assert.match(index, /ro-fix75-badge/);
});
