// 薑餅城雪夜祭轉蛋設定（GM 面板可改）。
// 預設值 = 上游 v2.3.0 原設定；GM 保存後寫入 localStorage，
// 並經雲端 grants 同步給其他玩家（見 standalone-gm.js）。
// 本模組在 standalone-xmas.js / standalone-xmas-cards.js 載入時同步讀取，
// 因此獎池與機率在開球前就已套用。
export const XMAS_GACHA_CONFIG_KEY = "ro-xmas-gacha-config-v1";
export const XMAS_GACHA_CLOUD_TITLE = "[GM設定] 薑餅城聖誕轉蛋";
export const XMAS_GACHA_BALLS = [3, 4, 5];
export const XMAS_GACHA_SLOTS = ["head_top", "head_mid", "head_low", "garb"];

const cos = (slot, ids) => ids.map((id) => ({ id, slot }));

export const XMAS_GACHA_DEFAULT = {
  v: 1,
  cosmetics: {
    3: [...cos("head_top", [2236, 5381, 5382, 5384, 5738, 5742, 18671, 19413, 19955, 19686, 19976, 20222, 31132, 400232]), ...cos("head_low", [5811])],
    4: [...cos("head_top", [31908, 400558, 400585, 19685, 20269]), ...cos("head_mid", [5610]), ...cos("head_low", [420428])],
    5: [...cos("head_top", [19543, 31620, 400708]), ...cos("head_mid", [31179]), ...cos("head_low", [20071, 18903])],
  },
  cards: { 3: [4109, 4417, 4415, 4243, 95101, 95102], 4: [4318], 5: [4324] },
  cardRates: { 3: 0.01, 4: 0.02, 5: 0.02 },
  stockChance: 1,
  stockCosts: { 3: 20, 4: 10, 5: 5 },
};

const clone = (o) => JSON.parse(JSON.stringify(o));
const posInt = (v) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) && n > 0 ? n : null; };
const rate = (v, d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : d; };

export function sanitizeXmasGachaConfig(input) {
  const out = clone(XMAS_GACHA_DEFAULT);
  if (!input || typeof input !== "object") return out;
  for (const ball of XMAS_GACHA_BALLS) {
    const list = input.cosmetics && input.cosmetics[ball];
    if (Array.isArray(list)) {
      const seen = new Set(); const clean = [];
      for (const e of list) {
        const id = posInt(e && e.id); const slot = e && e.slot;
        if (!id || !XMAS_GACHA_SLOTS.includes(slot) || seen.has(id)) continue;
        seen.add(id); clean.push({ id, slot });
        if (clean.length >= 60) break;
      }
      if (clean.length) out.cosmetics[ball] = clean;
    }
    const cards = input.cards && input.cards[ball];
    if (Array.isArray(cards)) {
      out.cards[ball] = [...new Set(cards.map(posInt).filter(Boolean))].slice(0, 60);
    }
    if (input.cardRates) out.cardRates[ball] = rate(input.cardRates[ball], out.cardRates[ball]);
    if (input.stockCosts) {
      const n = posInt(input.stockCosts[ball]);
      if (n) out.stockCosts[ball] = Math.min(999, n);
    }
  }
  out.stockChance = rate(input.stockChance, out.stockChance);
  return out;
}

export function loadXmasGachaConfig() {
  try {
    if (typeof localStorage === "undefined") return clone(XMAS_GACHA_DEFAULT);
    const raw = localStorage.getItem(XMAS_GACHA_CONFIG_KEY);
    if (!raw) return clone(XMAS_GACHA_DEFAULT);
    return sanitizeXmasGachaConfig(JSON.parse(raw));
  } catch { return clone(XMAS_GACHA_DEFAULT); }
}

export function saveXmasGachaConfigLocal(config) {
  const clean = sanitizeXmasGachaConfig(config);
  try { localStorage.setItem(XMAS_GACHA_CONFIG_KEY, JSON.stringify(clean)); } catch {}
  return clean;
}

export const XMAS_GACHA_CONFIG = loadXmasGachaConfig();
