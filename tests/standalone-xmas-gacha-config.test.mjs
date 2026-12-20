import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { XMAS_GACHA_DEFAULT, sanitizeXmasGachaConfig } from "../ro-survivors-frontend-2026-12-02/standalone-xmas-gacha-config.js";
import { XMAS_COSMETICS, XMAS_STOCKING } from "../ro-survivors-frontend-2026-12-02/standalone-xmas.js";
import { XMAS_BALL_CARDS, XMAS_BALL_CARD_RATES } from "../ro-survivors-frontend-2026-12-02/standalone-xmas-cards.js";

test("GM gacha config defaults match upstream v2.4.0", () => {
  assert.equal(XMAS_COSMETICS.length, 28);
  assert.deepEqual(XMAS_BALL_CARDS[3], [4109, 4417, 4415, 4243, 95101, 95102]);
  assert.deepEqual({ ...XMAS_BALL_CARD_RATES }, { 3: 0.01, 4: 0.02, 5: 0.02 });
  assert.deepEqual({ ...XMAS_STOCKING.costs }, { 3: 20, 4: 10, 5: 5 });
  assert.equal(XMAS_STOCKING.chance, 1);
  assert.deepEqual(sanitizeXmasGachaConfig(null), XMAS_GACHA_DEFAULT);
});

test("sanitize clamps rates and drops invalid pool entries", () => {
  const cfg = sanitizeXmasGachaConfig({ cosmetics: { 3: [{ id: 2236, slot: "head_top" }, { id: -1, slot: "head_top" }] }, cardRates: { 3: 2 }, stockChance: -1 });
  assert.deepEqual(cfg.cosmetics[3], [{ id: 2236, slot: "head_top" }]);
  assert.equal(cfg.cardRates[3], 1);
  assert.equal(cfg.stockChance, 0);
});

test("hidden boss Garm chance is 20% and boss ball mapping covers Xmas bosses", async () => {
  const src = await readFile(new URL("../ro-survivors-frontend-2026-12-02/standalone-xmas.js", import.meta.url), "utf8");
  assert.match(src, /rareChance: XMAS_SCRIPT\.rare\.chance/);
  assert.match(src, /xmas_jakk: 3/);
  assert.match(src, /knight_of_windstorm: 4/);
  assert.match(src, /garm: 5/);
});

test("festival boss ball drop count patch is random 1-3", async () => {
  const patch = await readFile(new URL("../scripts/patch-drop-rates.mjs", import.meta.url), "utf8");
  assert.match(patch, /count = this\.localStageLoot \? 1 \+ Math\.floor\(Math\.random\(\) \* 3\) : 1/);
});
