// Fork-only drop-rate patch, applied to the staged Pages copy (never to the
// checked-in bundles) so Auto Sync merges stay clean.
//
// Rates: card + pet egg, normal monster 0.1% -> 1%, boss/mini-boss 1% -> 2%.
// Gear/weapon drops from normal monsters: unchanged (~0.1% per item,
// reverted from the earlier ~0.5% at the owner's request).
// Pity: 10 consecutive eligible boss kills without a card drop (20 for a pet
// egg) force the drop. Counters live in localStorage per boss id and
// per kind ("ro-survivors.pity.v1"), so they survive across runs/devices only
// on the same browser (not part of cloud save).
// EXP and zeny gains x3 (solo and co-op; see gainExp / dropPickup anchors).
// Festival gacha Boss-card rates 1/2/2% -> 5/8/10%.
// Gear quality weights: unchanged (upstream 55/25/13/6.6/1.5/0; the earlier
// boost to 40/25/18/10/5/2 was reverted at the owner's request).
// Louyang festival: solo hidden boss (dark_snake_lord) chance 20% -> 10%
// (incense still 100%, party still always spawns via partyRareRoll), and
// festival balls drop a random 1-3 per award (festival/white-lady/
// snake-lord balls alike).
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
    /const localFestivalCardRates=Object\.assign\(\[\.01,\.02,\.02\],XMAS_BALL_CARD_RATES,NEW_YEAR_BALL_CARD_RATES\)/g,
    "const localFestivalCardRates=Object.assign([.05,.08,.10],XMAS_BALL_CARD_RATES,NEW_YEAR_BALL_CARD_RATES)",
    "festival gacha card rates");
  // fix93: 2.17.1 main imports FESTIVALS but not FESTIVAL_SCRIPTS, so pt[newyear] is undefined and sn() crashes on .bosses at load. Register festival scripts into pt.
  text = replaceOnce(text,/import \{ FESTIVALS,/g,"import{ FESTIVALS, FESTIVAL_SCRIPTS,","festival scripts import");
  text = replaceOnce(text,/function sn\(a\)\s*\{\s*const e\s*=\s*pt\[a\]/g,"Object.assign(pt,FESTIVAL_SCRIPTS);function sn(a){const e=pt[a]","register festival scripts");
  // fix93: autoStoreGear definition lost in merge; storeExcess imported unused.
  // fix98: fitsOffhand definition also lost in merge (ERR:fitsOffhand is not
  // defined at boot when a character has a shield equipped, blocking the
  // main menu). A shield-slot item fits when it is a shield, or a weapon
  // type the job may wield off-hand (V5/offhandTypes, e.g. assassin dagger).
  text = replaceOnce(text,/function js\(\)\s*\{/g,"function autoStoreGear(stash,characters,released,migrate){const result=storeExcess(kafraStorage,saveKey,stash,wornGear(characters),released,migrate);return !!(result&&result.moved&&result.moved.length);}function fitsOffhand(character,uid){const item=character&&character.inventory&&character.inventory.find(entry=>entry.uid===uid);const definition=item&&Ae[item.itemId];return !!definition&&(definition.slot===\"shield\"||V5(character.job,definition));}function js() {","define autoStoreGear+fitsOffhand");
  // fix98: Yo(stash) lost its characters parameter in the merge but still
  // reads `characters` (callers pass it as the second argument); restore it
  // with a Tn() fallback so saving/normalizing cannot ReferenceError next.
  text = replaceOnce(text,/function Yo\(stash\) \{/g,"function Yo(stash,characters){characters=characters??Tn();","Yo characters parameter");
  // Festival balls random 1-3: seasonBall is the single ball-drop entry
  // point (sR maps each festival boss to ball 0/1/2; the rice-cake/
  // spring-rabbit group still yields one award, now of 1-3). Each runBalls
  // entry credits one ball material at run end (io()), so pushing `count`
  // entries and dropping `count` pickups makes the payout random 1-3 for
  // every ball type, solo and party
  // (the party ledger syncs runBalls by count). Non-local (server-loot) runs
  // keep the original single visual, since the server credits those balls.
  text = replaceOnce(
    text,
    /seasonBall\(enemy\)\{[\s\S]*?this\.dropPickup\("ball"[^;]*;\s*\}/g,
    'seasonBall(enemy){\n' +
    '  if(!this.script.season)return;\n' +
    '  const ball=sR[enemy.def.id];\n' +
    '  if(ball===undefined||enemy.def.group&&this.bosses.some(b=>b!==enemy&&!b.dead&&b.def.group===enemy.def.group))return;\n' +
    '  const count = this.localStageLoot ? 1 + Math.floor(Math.random() * 3) : 1;\n' +
    '  if(this.localStageLoot&&!(this.standaloneParty&&this.coop?.replica&&this.partyFestivalSynced)){for(let i=0;i<count;i++)this.runBalls.push(ball);if(!this.standaloneParty)checkpointImportantRun(this);}\n' +
    '  for(let i=0;i<count;i++)this.dropPickup("ball",enemy.x+(i-(count-1)/2)*18,enemy.y+10,ball);\n' +
    '}',
    "festival balls random 1-3 seasonBall()");
  // Simple/easy gear quality weights left at upstream [55,25,13,6.6,1.5,0];
  // the earlier boost was reverted.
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
  // Gear/weapon chance QX(): mob constants left at upstream 15e-5+15e-5*s
  // (~0.1% per item); the earlier 4x boost to ~0.5% was reverted.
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
  // Louyang hidden boss: solo dark_snake_lord chance 20% -> 10%. This is
  // the m.rare.chance read by the solo roll (incense overrides it with
  // incenseChance=1) and by the festival NPC text, so the displayed rate
  // updates too. Party runs ignore it (partyRareRoll always adds the boss).
  text = replaceOnce(
    text,
    /rare:\{id:"dark_snake_lord",t:846,chance:\.2\}/g,
    'rare:{id:"dark_snake_lord",t:846,chance:.1}',
    "louyang hidden boss chance");
  // Quality definition weights left at upstream (Legendary 1.5, Relic 0);
  // the earlier boost was reverted.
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
  // Festival balls random 1-3 makes a full Louyang ledger at most 21
  // entries (7 awards x 3),
  // over the party sync/protocol validation cap of 32, which would reject
  // the whole ledger packet. Raise both staged caps to 160 (headroom for
  // future awards); the checked-in standalone files stay untouched.
  const ballCaps = [
    ["standalone-party-combat.js", /\|\| balls\.length > 32 \|\|/g, "|| balls.length > 160 ||"],
    ["standalone-party-protocol.js", /value\.balls\.length > 32/g, "value.balls.length > 160"],
  ];
  for (const [name, pattern, replacement] of ballCaps) {
    const path = join(gameRoot, name);
    if (!existsSync(path)) {
      throw new Error(`patch-drop-rates: missing ${name} in staged game; update scripts/patch-drop-rates.mjs anchors.`);
    }
    writeFileSync(path, replaceOnce(readFileSync(path, "utf8"), pattern, replacement, `${name} festival balls cap`));
  }
}
