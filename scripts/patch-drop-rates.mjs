// Fork-only drop-rate patch, applied to the staged Pages copy (never to the
// checked-in bundles) so Auto Sync merges stay clean.
//
// Rates: card + pet egg, normal monster 0.1% -> 1%, boss/mini-boss 1% -> 2%.
// Pity: 10 consecutive eligible boss kills without a card (20 for an egg) drop
// force the drop on the 10th (resp. 20th). Counters live in localStorage per boss id and
// per kind ("ro-survivors.pity.v1"), so they survive across runs/devices only
// on the same browser (not part of cloud save).
//
// If upstream renames/restructures these minified anchors, this throws during
// staging instead of silently shipping the old rates; update the anchors here.
import {existsSync, readdirSync, readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";

const PITY_HELPER =
  'function __gmPity(kind,id,boss,eligible,rolled){' +
  'if(!boss||!eligible)return rolled;' +
  'try{const k="ro-survivors.pity.v1";' +
  'const s=JSON.parse(localStorage.getItem(k)||"{}");' +
  'const key=kind+":"+id;' +
  'if(rolled){s[key]=0}' +
  'else{s[key]=(s[key]||0)+1;if(s[key]>=(kind==="card"?10:20)){s[key]=0;' +
  'localStorage.setItem(k,JSON.stringify(s));return true}}' +
  'localStorage.setItem(k,JSON.stringify(s));return rolled}' +
  'catch{return rolled}}';

function replaceOnce(text, pattern, replacement, label) {
  const matches = text.match(pattern);
  if (!matches || matches.length !== 1) {
    throw new Error(
      `patch-drop-rates: expected exactly 1 match for ${label}, found ${matches?.length ?? 0}. ` +
      `Upstream bundle changed; update scripts/patch-drop-rates.mjs anchors.`);
  }
  return text.replace(pattern, replacement);
}

function patchMainBundle(text) {
  // Pet egg base rate: un(boss) 1% / un(mob) 0.1% -> 2% / 1%.
  // Also inject the pity helper next to it.
  text = replaceOnce(
    text,
    /function un\(a\)\{return a\?\.01:\.001\}/g,
    `function un(a){return a?.02:.01}${PITY_HELPER}`,
    "pet egg rate un()");
  // Card drop roll in killEnemy: o&&ge()<u&&...dropPickup("card",...)
  // u is 0 when ineligible (story/server/season/easy boss), so u>0 gates pity.
  text = replaceOnce(
    text,
    /o&&ge\(\)<u&&/g,
    'o&&__gmPity("card",e.def.id,!!e.def.boss,u>0,ge()<u)&&',
    "card drop roll");
  // Egg drop roll: ...&&ge()<un(!!e.def.boss)*c&&(...dropPickup("egg",...))
  // Preceding conditions already gate eligibility (pet exists, not owned this
  // run via noEgg, not story/server/season).
  text = replaceOnce(
    text,
    /ge\(\)<un\(!!e\.def\.boss\)\*c/g,
    '__gmPity("egg",e.def.id,!!e.def.boss,!!e.def.boss,ge()<un(!!e.def.boss)*c)',
    "egg drop roll");
  return text;
}

function patchSoulLinker(text) {
  // Card base rates: {boss:.01,mob:.001} -> {boss:.02,mob:.01}
  // (easy mode multiplies mob rate by 0.5, so easy mob becomes 0.5%.)
  return replaceOnce(
    text,
    /\{boss:\.01,mob:\.001\}/g,
    "{boss:.02,mob:.01}",
    "card rates {boss,mob}");
}

export function patchDropRates(gameRoot) {
  const buildDir = join(gameRoot, "build");
  if (!existsSync(buildDir)) return;
  let main = 0, soul = 0;
  for (const name of readdirSync(buildDir)) {
    if (!name.endsWith(".js")) continue;
    const path = join(buildDir, name);
    const text = readFileSync(path, "utf8");
    if (name.startsWith("main-")) {
      writeFileSync(path, patchMainBundle(text));
      main++;
    } else if (name.startsWith("soul_linker-")) {
      writeFileSync(path, patchSoulLinker(text));
      soul++;
    }
  }
  if (main !== 1 || soul !== 1) {
    throw new Error(`patch-drop-rates: expected 1 main + 1 soul_linker bundle, found ${main}/${soul}`);
  }
}
