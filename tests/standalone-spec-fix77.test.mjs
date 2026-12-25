import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const main = readFileSync(new URL("build/main-B5fPZH1M.js", root), "utf8");
const soul = readFileSync(new URL("build/soul_linker-JI7_ZzFw.js", root), "utf8");
const index = readFileSync(new URL("index.html", root), "utf8");

// Mirror fix77 soul logic: t5 budget / OK remaining / KK gate
const XK = {1:50, 2:50, 3:100};
const rank = {acolyte:1, monk:2};
const ancestors = {monk:["acolyte","monk"]};
const t5 = (t,e,a=t,unlock)=> a===t ? (unlock && (rank[a]??1)>=2 ? Math.max(e,167) : e)
  : ancestors[t].includes(a) ? XK[rank[a]??1] : 0;
const OK = (t,e,spent,o=t,unlock)=> Math.max(0, t5(t,e,o,unlock)-spent);
const KK = (branch,spent,s)=> (Array.isArray(s)?s.includes(branch):s===branch)
  && OK("monk",100,spent,"monk", Array.isArray(s)&&s.filter(x=>x===0||x===1||x===2).length>=3) > 0;

test("fix77 Nekopp 73+21+6=100 keeps clicking to 167", () => {
  const sel=[1,0,2]; let spent=100;
  assert.equal(OK("monk",100,spent,"monk",true),67); // remaining display
  assert.equal(t5("monk",100,"monk",true),167);      // spent/budget display 100/167
  while(spent<167){ assert.equal(KK(spent%3,spent,sel),true); spent++; }
  assert.equal(KK(0,167,sel),false);
  assert.equal(OK("monk",100,167,"monk",true),0);
  // first-job budget unchanged
  assert.equal(t5("monk",100,"acolyte",true),50);
});

test("fix77 friend capped at 100, advanced ids do not trigger unlock", () => {
  assert.equal(t5("monk",100,"monk",false),100);
  assert.equal(OK("monk",100,100,"monk",false),0);
  assert.equal(KK(0,99,[1,0]),true);
  assert.equal(KK(0,100,[1,0]),false);
  assert.equal(KK(0,100,[1,0,"advanced-id"]),false); // length 3 but only 2 branches
  assert.equal(KK(2,50,[1,0]),false);
});

test("fix77 source wiring + version", () => {
  assert.match(soul, /unlock&&\(\$n\(a\)\.rank\?\?1\)>=2\?Math\.max\(e,167\)/);
  assert.match(soul, /OK\(e,a,o,t\.job,fix77\)>0/);
  assert.match(main, /UP\(t\.job,t\.jobLevel,t\.talents,i\(\),t\.gmSpecUnlock\)/);
  assert.match(main, /Rk\(a\.job,a\.jobLevel,s,a\.gmSpecUnlock\)/);
  assert.match(index, /20261226fix77/);
  assert.match(index, /ro-fix77-badge/);
});
