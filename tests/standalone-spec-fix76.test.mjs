import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const main = readFileSync(new URL("build/main-B5fPZH1M.js", root), "utf8");
const soul = readFileSync(new URL("build/soul_linker-JI7_ZzFw.js", root), "utf8");
const index = readFileSync(new URL("index.html", root), "utf8");

// Panel click path: createTalentPanel.canAdd -> ob(node,job,jobLevel,talents,Mv(hero))
// ob is soul KK(t,e,a,o,s): UK(t,s) branch lock + (s.length>=3 || budget>0)
const UK = (t, e) => Array.isArray(e) ? e.includes(t.branch) : e === t.branch;
const KK = (t, spent, s) => UK(t, s) && (Array.isArray(s) && s.length >= 3 || 100 - spent > 0);
const MvOld = (chosen) => chosen.length === 2 ? chosen : chosen[0];
const MvNew = (chosen) => chosen.length >= 2 ? chosen : chosen[0];

test("fix76 root cause: Mv collapsed 3 branches to scalar chosen[0]", () => {
  const chosen = [1, 0, 2]; // Nekopp 連擊/氣彈/阿修羅 after GM unlock
  assert.equal(MvOld(chosen), 1);
  assert.equal(KK({ branch: 0 }, 73, MvOld(chosen)), false); // 氣彈頂節點點擊無效
  assert.equal(KK({ branch: 2 }, 73, MvOld(chosen)), false); // 阿修羅頂節點點擊無效
  assert.match(main, /return chosen\.length >= 2 \? chosen/);
});

test("fix76 panel click sequence: 73 spent, then 氣彈/阿修羅 top nodes clickable past 100", () => {
  const selection = MvNew([1, 0, 2]);
  assert.deepEqual(selection, [1, 0, 2]);
  let spent = 73;
  assert.equal(KK({ branch: 0 }, spent, selection), true); spent += 27; // to 100
  assert.equal(KK({ branch: 2 }, spent, selection), true); // budget unlocked at 100
  spent = 167;
  assert.equal(KK({ branch: 0 }, spent, selection), true);
  // friend: two branches, budget still caps at 100, third branch locked
  const friend = MvNew([1, 0]);
  assert.equal(KK({ branch: 0 }, 99, friend), true);
  assert.equal(KK({ branch: 0 }, 100, friend), false);
  assert.equal(KK({ branch: 2 }, 50, friend), false);
});

test("fix76 third specialization label + version badge", () => {
  assert.match(main, /l===chosen\[2\]\?S\("Tercera especialización","Third specialization","第三專精"/);
  assert.match(soul, /const fix73=Array\.isArray\(s\)&&s\.length>=3/);
  assert.match(index, /20261226fix76/);
  assert.match(index, /ro-fix76-badge/);
});
