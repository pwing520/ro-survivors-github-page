import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const root = new URL("../ro-survivors-frontend-2026-12-02/", import.meta.url);
const standalone = readFileSync(new URL("standalone-cloud-save.js", root), "utf8");
const soul = readFileSync(new URL("build/soul_linker-JI7_ZzFw.js", root), "utf8");
const index = readFileSync(new URL("index.html", root), "utf8");

test("fix74 disables stale repair overwrites", () => {
  assert.match(standalone, /setTimeout\(\(\)=>\{return;try\{const P=progressStorage/);
  assert.match(standalone, /function sync\(\)\{return; \/\/ fix74 stale localStorage/);
});
test("fix74 mirror stamps rl and localStorage plain", () => {
  assert.match(soul, /rl\.set\(a,fix71Mirror\(a,e\)\)/);
  assert.match(soul, /localStorage\.setItem\(k,v\)/);
});
test("fix74 badge shows build brief and version", () => {
  assert.match(standalone, /fix74 L:/);
  assert.match(standalone, /cards\$\{cards\}/);
  assert.match(index, /20261225fix74/);
  assert.match(index, /ro-fix74-badge/);
});
test("timeline: stamped new build beats stale plain/doc", () => {
  const merge = (plain, incoming) => {
    const rich = c => Object.values(c.equipped||{}).reduce((n,v)=>n+(v?10+(v.cards?.filter(Boolean).length||0)*25:0),0)
      + Object.values(c.talents||{}).reduce((n,v)=>n+v*5,0);
    const ps=plain._syncAt||0, is=incoming._syncAt||0;
    return (ps>is || (ps===is && rich(plain)>=rich(incoming))) ? plain : incoming;
  };
  const oldB={name:"Nekopp",spec:0,talents:{a:55},equipped:{weapon:{cards:[]}},_syncAt:1000};
  const newB={name:"Nekopp",spec:1,talents:{b:55},equipped:{weapon:{cards:[1,2,3,4]}},_syncAt:2000};
  assert.equal(merge(newB, oldB), newB); // reload old doc restore
  assert.equal(merge(oldB, newB), newB); // stale plain vs stamped cloud/doc
});
