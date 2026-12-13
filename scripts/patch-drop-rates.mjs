// Fork-only drop-rate patch, applied to the staged Pages copy (never to the
// checked-in bundles) so Auto Sync merges stay clean.
//
// Rates: card + pet egg, normal monster 0.1% -> 1%, boss/mini-boss 1% -> 2%.
// Gear/weapon drops from normal monsters: ~0.1% per item -> ~0.5% per item
// (4x the mob branch of the gear chance function; boss gear already drops
// at 15-45% per roll and is unchanged).
// Pity: 10 consecutive eligible boss kills without a card drop (20 for a pet
// egg) force the drop. Counters live in localStorage per boss id and
// per kind ("ro-survivors.pity.v1"), so they survive across runs/devices only
// on the same browser (not part of cloud save).
// EXP and zeny gains x3 (solo and co-op; see gainExp / dropPickup anchors).
// Festival gacha Boss-card rates 1/2/2% -> 5/8/10%.
// Simple gear quality weights 55/25/13/6.6/1.5/0 -> 40/25/18/10/5/2
// (Legendary and Relic much more common; Relic no longer impossible).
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

function replaceAllCounted(text, pattern, replacement, label, expected) {
  const matches = text.match(pattern);
  if (!matches || matches.length !== expected) {
    throw new Error(
      `patch-drop-rates: expected ${expected} matches for ${label}, found ${matches?.length ?? 0}. ` +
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
  // EXP x3: gainExp is the single EXP entry point (gems, chests, pickups).
  // Multiplying outside the coop ternary keeps co-op averaging/gain intact
  // and triples the result in both solo and party play.
  text = replaceOnce(
    text,
    /gainExp\(e\)\{this\.exp\+=e\*\(this\.coop\?this\.coop\.expMult\(this\.stats\.expMult\):this\.stats\.expMult\)/g,
    "gainExp(e){this.exp+=3*e*(this.coop?this.coop.expMult(this.stats.expMult):this.stats.expMult)",
    "EXP x3 gainExp()");
  // Zeny x3: every zeny drop (mob/elite/boss/zenyPayout, partyZeny already
  // folded into the value n by callers) funnels through dropPickup, where
  // m = n * L7 * zenyMult before solo rounding / co-op floor. Tripling m
  // triples payouts in both solo and co-op.
  text = replaceOnce(
    text,
    /const m=n\*L7\*this\.stats\.zenyMult/g,
    "const m=3*n*L7*this.stats.zenyMult",
    "zeny x3 dropPickup()");
  // Festival gacha Boss-card rates.
  text = replaceOnce(
    text,
    /const localFestivalCardRates=\[\.01,\.02,\.02\]/g,
    "const localFestivalCardRates=[.05,.08,.10]",
    "festival gacha card rates");
  // Simple/easy gear quality weights (rollGearQuality + rollT3GearQuality easy).
  text = replaceAllCounted(
    text,
    /\[55,25,13,6\.6,1\.5,0\]/g,
    "[40,25,18,10,5,2]",
    "gear quality weights",
    2);
  return text;
}

function patchSoulLinker(text) {
  // Card base rates: {boss:.01,mob:.001} -> {boss:.02,mob:.01}
  // (easy mode multiplies mob rate by 0.5, so easy mob becomes 0.5%.)
  text = replaceOnce(
    text,
    /\{boss:\.01,mob:\.001\}/g,
    "{boss:.02,mob:.01}",
    "card rates {boss,mob}");
  // Gear/weapon chance QX(itemId, rate, isBoss): the mob branch
  // (15e-5+15e-5*s)*3, times the caller's x2 mob factor and difficulty D,
  // gave ~0.09-0.17% per item depending on the table rate (rate 50: 0.132%).
  // Quadrupling the mob constants gives ~0.36-0.68% per item at D=1
  // (rate 50: 0.528%, rate 100: 0.564%), i.e. about 0.5% for typical weapons
  // including the knuckle/katar table (rate 50). Boss branch (.1+.05*s,
  // weapon .05) is untouched. QX is shared by the local drop loop, the
  // mystery-drop odds and the seeded/server drop path, so all stay in sync.
  text = replaceOnce(
    text,
    /a\?\.1\+\.05\*s:15e-5\+15e-5\*s/g,
    "a?.1+.05*s:6e-4+6e-4*s",
    "gear mob chance QX()");
  // Zeny x3 for the two skill payouts that bypass dropPickup and credit
  // e.zeny directly (coinZeny / greedZeny), so all zeny income triples.
  text = replaceOnce(
    text,
    /e\.zeny\+=Math\.round\(\(e2\+a\.def\.exp\/4\)\*\(1\+ie\(e,"coinZeny"\)\)\*e\.stats\.zenyMult\)/g,
    'e.zeny+=Math.round(3*(e2+a.def.exp/4)*(1+ie(e,"coinZeny"))*e.stats.zenyMult)',
    "zeny x3 coinZeny skill");
  text = replaceOnce(
    text,
    /e\.zeny\+=Math\.round\(\(1\+ie\(e,"greedZeny"\)\)\*e\.stats\.zenyMult\)/g,
    'e.zeny+=Math.round(3*(1+ie(e,"greedZeny"))*e.stats.zenyMult)',
    "zeny x3 greedZeny skill");
  // Quality definition weights (display / other rolls) match the new spread.
  text = replaceOnce(
    text,
    /name:"Legendario",nameF:"Legendaria",cls:"r4",color:16751150,mult:3,baseMult:1\.2,weight:1\.5\},\{name:"Relic",nameF:"Relic",cls:"r5",color:14694735,mult:3,baseMult:1\.2,weight:0\}/g,
    'name:"Legendario",nameF:"Legendaria",cls:"r4",color:16751150,mult:3,baseMult:1.2,weight:5},{name:"Relic",nameF:"Relic",cls:"r5",color:14694735,mult:3,baseMult:1.2,weight:2}',
    "quality definition weights");
  return text;
}

export function patchDropRates(gameRoot) {
  const buildDir = join(gameRoot, "build");
  // Test fixtures stage a tree without build/; nothing to patch there.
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
