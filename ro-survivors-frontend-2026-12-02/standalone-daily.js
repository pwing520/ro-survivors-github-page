// 每日簽到：雲端登入、選完角色進入廣場後跳出，每天（台灣日期）領一次。
// 累積簽到不用連續：有領就算一天，隔天忘記不重置，累積到第 7 天領完後
// 刷新回到第 1 天循環。權威在伺服器：claim_daily() RPC 計算日期/累積天數並隨機
// 扭蛋數量與第 7 天王卡，寫入 daily_claims（主鍵防重領），前端只套用回傳
// reward。隨機獎勵在畫面上只寫「？？」，不顯示範圍；王卡只寫「隨機王卡」。
// 之後想再看簽到頁：找節慶主持人（或卡普拉職員）對話，面板裡有「每日簽到」。
import { progressStorage } from "./save-storage.js?v=20261224cloud17";
const accountKey = "ro-survivors.account.v1";
const charactersKey = "ro-survivors.characters.v1";
// 每天加 1 件金色傳說裝備（quality 4 / tier 2，伺服器隨機抽一般裝備，
// 排除王/塔/活動專屬）；部位依天數順序，第 7 天武器依目前角色職業。
export const DAILY_GEAR_SLOTS = ["頭上", "頭中", "頭下", "鎧甲", "披肩", "鞋子", "武器"];

// 固定獎勵（顯示用；隨機部分由伺服器決定，畫面只寫 ？？）
// randomBall: 隨機扭蛋球素材 id（數量伺服器隨機）；randomCard: 隨機王卡
export const DAILY_REWARDS = [
  { kafra: 20000, dust: 200, materials: { 984: 5, 985: 5, 25761: 9 }, gearSlot: "頭上" },
  { kafra: 30000, dust: 300, materials: { 984: 8, 985: 8 }, randomBall: 25761, gearSlot: "頭中" },
  { kafra: 40000, dust: 400, materials: { 1011: 20, 984: 10, 985: 10 }, randomBall: 25761, gearSlot: "頭下" },
  { kafra: 50000, dust: 500, materials: { 984: 15, 985: 15 }, randomBall: 25761, gearSlot: "鎧甲" },
  { kafra: 70000, dust: 700, materials: { 984: 20, 985: 20 }, randomBall: 25761, gearSlot: "披肩" },
  { kafra: 100000, dust: 900, materials: { 984: 25, 985: 25 }, randomBall: 25761, gearSlot: "鞋子" },
  { kafra: 150000, dust: 1500, materials: { 984: 40, 985: 40 }, randomBall: 25764, randomCard: true, gearSlot: "武器" },
];
const MATERIAL_NAMES = {
  1010: "Phracon", 1011: "Emveretarcon", 984: "神之金屬", 985: "鋁",
  25761: "節慶扭蛋", 25764: "白素貞扭蛋",
};
// 第 7 天隨機王卡池（關卡王卡，非活動卡；名稱僅供領取後揭曉顯示）
export const BOSS_CARD_NAMES = {
  4147: "巴風特卡", 4168: "黑暗之王卡", 4140: "深淵騎士卡", 4137: "Drake 卡",
  300297: "哥布林王卡", 4174: "惡魔波利卡", 4054: "天使波利卡",
  4047: "幽靈波利卡", 4128: "黃金蟲卡", 4131: "月夜貓卡", 4123: "Eddga 卡",
};

export function taipeiDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}
export function shiftDate(dateStr, days) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}
export function dailyStatus(claims, today) {
  // 累積天數：以最近一次簽到為準 +1，不看間隔（忘記玩不重置）；
  // 第 7 天領完後刷新回第 1 天。streak 為循環內累積天數 1~7。
  const sorted = [...(claims ?? [])].sort((a, b) =>
    String(b.claim_date).localeCompare(String(a.claim_date)));
  const latest = sorted[0];
  if (latest?.claim_date === today) {
    return { claimedToday: true, streak: ((latest.streak - 1) % 7) + 1 };
  }
  return { claimedToday: false, streak: latest ? (latest.streak % 7) + 1 : 1 };
}
export const rewardForStreak = streak => DAILY_REWARDS[(streak - 1) % 7];

// 實際領到的獎勵文字（揭曉用，含隨機數量與王卡名稱）
export function rewardText(reward) {
  const parts = [];
  if (reward?.kafra) parts.push(`Kafra +${reward.kafra.toLocaleString()}`);
  if (reward?.dust) parts.push(`Dust +${reward.dust.toLocaleString()}`);
  for (const [id, qty] of Object.entries(reward?.materials ?? {})) {
    parts.push(`${MATERIAL_NAMES[id] ?? `素材 ${id}`} ×${qty}`);
  }
  for (const [id, qty] of Object.entries(reward?.cards ?? {})) {
    parts.push(`${BOSS_CARD_NAMES[id] ?? `卡片 ${id}`} ×${qty}`);
  }
  for (const entry of reward?.gear ?? []) {
    parts.push(`傳說${entry.slot ?? "裝備"} #${entry.itemId}（T${entry.tier ?? 2}）`);
  }
  return parts.join("、");
}
// 預覽列（固定顯示數量，隨機只寫 ？？／隨機王卡，不洩漏範圍）
export function previewRows(reward) {
  const rows = [];
  if (reward?.kafra) rows.push({ icon: "🪙", label: "Kafra 點數", qty: reward.kafra });
  if (reward?.dust) rows.push({ icon: "✨", label: "Dust", qty: reward.dust });
  for (const [id, qty] of Object.entries(reward?.materials ?? {})) {
    rows.push({ img: `./assets/items/${id}.png`, icon: "🎁",
      label: MATERIAL_NAMES[id] ?? `素材 ${id}`, qty });
  }
  if (reward?.randomBall) rows.push({ img: `./assets/items/${reward.randomBall}.png`,
    icon: "🎁", label: MATERIAL_NAMES[reward.randomBall], qty: "？？" });
  if (reward?.randomCard) rows.push({ icon: "🃏", label: "隨機王卡", qty: "？？" });
  if (reward?.gearSlot) rows.push({ icon: "👑", label: `傳說${reward.gearSlot}裝備`, qty: "？？" });
  return rows;
}

const readAccount = () => {
  try { return JSON.parse(progressStorage.getItem(accountKey)) ?? {}; } catch { return {}; }
};
const isQty = value => Number.isSafeInteger(value) && value > 0 && value <= 1e9;
export function applyReward(account, reward) {
  account.kafra ??= 0;
  account.dust ??= 0;
  account.materials ??= {};
  account.cards ??= {};
  if (isQty(reward?.kafra)) account.kafra += reward.kafra;
  if (isQty(reward?.dust)) account.dust += reward.dust;
  account.inventory ??= [];
  if (Array.isArray(reward?.gear)) {
    for (const entry of reward.gear.slice(0, 20)) {
      const itemId = Number(entry?.itemId);
      const qty = Math.min(99, Number(entry?.qty) || 0);
      if (!Number.isSafeInteger(itemId) || itemId <= 0 || qty <= 0) continue;
      for (let i = 0; i < qty; i++) {
        account.inventory.push({
          uid: `daily-${Date.now()}-${Math.floor(Math.random() * 1e9)}-${i}`,
          itemId,
          quality: Math.max(0, Math.min(5, Math.floor(Number(entry.quality)) || 0)),
          tier: Math.max(1, Math.min(3, Math.floor(Number(entry.tier)) || 1)),
          affixes: [], cards: [], isNew: true,
        });
      }
    }
  }
  for (const field of ["materials", "cards"]) {
    for (const [id, qty] of Object.entries(reward?.[field] ?? {})) {
      if (!/^[\w.-]{1,40}$/.test(id) || id === "__proto__" || !isQty(qty)) continue;
      account[field][id] = (account[field][id] ?? 0) + qty;
    }
  }
  return account;
}

const esc = text => String(text ?? "").replace(/[&<>"]/g,
  ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
const rowHTML = row => `<div class="daily-row">
  ${row.img ? `<img src="${esc(row.img)}" alt="" onerror="this.outerHTML='<span class=daily-ic>${row.icon}</span>'">`
    : `<span class="daily-ic">${row.icon}</span>`}
  <span class="daily-label">${esc(row.label)}</span>
  <b>×${typeof row.qty === "number" ? row.qty.toLocaleString() : esc(row.qty)}</b></div>`;

// 目前角色：廣場 #pb-name 比對 characters，找不到退回最高等角色
export function currentCharacter(characters, name) {
  const list = Array.isArray(characters) ? characters : [];
  if (!list.length) return null;
  const byName = name && list.find(c => c?.name === name);
  if (byName) return byName;
  return [...list].sort((a, b) =>
    ((b.level ?? 1) * 1000 + (b.jobLevel ?? 1)) - ((a.level ?? 1) * 1000 + (a.jobLevel ?? 1)))[0];
}
function currentJobGender() {
  try {
    const characters = JSON.parse(progressStorage.getItem(charactersKey)) ?? [];
    const name = document.getElementById("pb-name")?.textContent?.trim();
    const character = currentCharacter(characters, name);
    return {
      p_job: String(character?.job ?? character?.look?.job ?? "").slice(0, 40) || null,
      p_gender: ["m", "f"].includes(character?.look?.gender) ? character.look.gender : null,
    };
  } catch { return { p_job: null, p_gender: null }; }
}

async function init() {
  const { getSupabaseClient } = await import("./standalone-supabase.js");
  const client = await getSupabaseClient();
  if (!client) return;

  let currentUser = null;
  let lastStatus = null;
  let popupShownFor = null; // user id：自動彈窗每頁只跳一次

  function showPopup(status, { auto = false } = {}) {
    document.getElementById("daily-login-popup")?.remove();
    const cycleDay = (status.streak - 1) % 7;
    const cells = DAILY_REWARDS.map((reward, i) => {
      const state = i < cycleDay ? "done"
        : i === cycleDay ? (status.claimedToday ? "today-done" : "today") : "";
      const main = reward.randomCard ? { icon: "🃏" }
        : { img: `./assets/items/${reward.randomBall ?? 25761}.png`, icon: "🎁" };
      const badge = i === 0 ? "×9" : "×？？";
      return `<button type="button" class="daily-cell ${state}" data-day="${i}">
        <div class="daily-day">${state === "done" || state === "today-done" ? "✓" : `第 ${i + 1} 天`}</div>
        ${main.img ? `<img class="daily-main" src="${main.img}" alt="" onerror="this.outerHTML='<span class=daily-main-ic>${main.icon}</span>'">`
          : `<span class="daily-main-ic">${main.icon}</span>`}
        <div class="daily-badge">${badge}</div></button>`;
    }).join("");
    const overlay = document.createElement("div");
    overlay.id = "daily-login-popup";
    overlay.innerHTML = `
      <style>
        #daily-login-popup{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(20,16,40,.55);padding:10px;box-sizing:border-box}
        #daily-login-popup .daily-box{background:linear-gradient(#fffdf6,#fff3da);border:3px solid #d9a441;border-radius:16px;max-width:min(94vw,620px);width:100%;box-shadow:0 12px 40px rgba(0,0,0,.35);font-family:inherit;text-align:center;overflow:hidden}
        #daily-login-popup .daily-title{background:linear-gradient(#5b8dd9,#3a6bc0);color:#fff;font-size:21px;font-weight:800;padding:10px;text-shadow:0 1px 2px rgba(0,0,0,.4)}
        #daily-login-popup .daily-sub{margin:10px 0 2px;color:#7a4a12;font-size:15px;font-weight:700}
        #daily-login-popup .daily-hint{margin:0 0 12px;color:#8a6a3a;font-size:12px}
        #daily-login-popup .daily-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;padding:0 14px}
        #daily-login-popup .daily-cell{background:#fff;border:2px solid #e8d5ae;border-radius:12px;padding:8px 2px 6px;color:#6b5322;cursor:pointer;font-family:inherit}
        #daily-login-popup .daily-cell:hover{border-color:#e07b2a}
        #daily-login-popup .daily-cell.selected{border-color:#3a6bc0;box-shadow:0 0 0 2px #a9c6f2}
        #daily-login-popup .daily-cell.done{opacity:.45}
        #daily-login-popup .daily-cell.today{border-color:#e07b2a;background:#fff1d6;box-shadow:0 0 0 2px #ffd28a}
        #daily-login-popup .daily-cell.today-done{border-color:#7ab648;background:#eef7e2}
        #daily-login-popup .daily-day{font-weight:800;font-size:12px}
        #daily-login-popup .daily-main{width:40px;height:40px;object-fit:contain;image-rendering:pixelated}
        #daily-login-popup .daily-main-ic{font-size:34px;line-height:40px;display:block}
        #daily-login-popup .daily-badge{font-weight:800;color:#c25e10;font-size:13px}
        #daily-login-popup .daily-detail{margin:12px 14px 0;background:#fff;border:2px solid #e8d5ae;border-radius:12px;padding:8px 12px;text-align:left;min-height:44px}
        #daily-login-popup .daily-detail h3{margin:0 0 6px;color:#7a4a12;font-size:14px}
        #daily-login-popup .daily-row{display:flex;align-items:center;gap:8px;padding:2px 0;color:#5b451a;font-size:14px}
        #daily-login-popup .daily-row img{width:26px;height:26px;object-fit:contain;image-rendering:pixelated}
        #daily-login-popup .daily-ic{width:26px;text-align:center;font-size:20px}
        #daily-login-popup .daily-label{flex:1}
        #daily-login-popup .daily-actions{padding:14px}
        #daily-login-popup .daily-claim{background:linear-gradient(#f59a3c,#e07b2a);color:#fff;border:0;border-radius:999px;padding:11px 34px;font-size:17px;font-weight:800;cursor:pointer;box-shadow:0 3px 0 #b55a12}
        #daily-login-popup .daily-claim:disabled{background:#c9b896;box-shadow:none;cursor:default}
        #daily-login-popup .daily-close{display:block;margin:8px auto 0;background:none;border:0;color:#8a6a3a;font-size:13px;cursor:pointer}
        #daily-login-popup .daily-reveal{padding:6px 14px 0;color:#7a4a12;font-weight:800;font-size:16px}
        @media (max-width:560px){#daily-login-popup .daily-grid{grid-template-columns:repeat(4,1fr)}}
      </style>
      <div class="daily-box">
        <div class="daily-title">🎁 每日簽到</div>
        <p class="daily-sub">今天是累積簽到第 ${status.streak} 天</p>
        <p class="daily-hint">不用連續登入，累積滿 7 天刷新・點格子看獎勵・？？是隨機獎勵，領了才知道</p>
        <div class="daily-grid">${cells}</div>
        <div class="daily-detail" id="daily-detail"></div>
        <div class="daily-reveal" id="daily-reveal"></div>
        <div class="daily-actions">
          <button class="daily-claim" id="daily-claim-btn" ${status.claimedToday ? "disabled" : ""}>
            ${status.claimedToday ? "今天已簽到 ✓" : "簽到領獎"}</button>
          <button class="daily-close" id="daily-close-btn">關閉（之後找節慶主持人可再看）</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const detail = overlay.querySelector("#daily-detail");
    const showDetail = i => {
      overlay.querySelectorAll(".daily-cell").forEach((cell, j) =>
        cell.classList.toggle("selected", j === i));
      detail.innerHTML = `<h3>第 ${i + 1} 天獎勵${i === cycleDay ? "（今天）" : ""}</h3>` +
        previewRows(DAILY_REWARDS[i]).map(rowHTML).join("");
    };
    overlay.querySelectorAll(".daily-cell").forEach(cell =>
      cell.addEventListener("click", () => showDetail(Number(cell.dataset.day))));
    showDetail(cycleDay);
    overlay.querySelector("#daily-close-btn").onclick = () => overlay.remove();
    overlay.addEventListener("click", event => { if (event.target === overlay) overlay.remove(); });

    const claimButton = overlay.querySelector("#daily-claim-btn");
    if (!status.claimedToday) claimButton.onclick = async () => {
      claimButton.disabled = true;
      claimButton.textContent = "簽到中…";
      try {
        const { data, error } = await client.rpc("claim_daily", currentJobGender());
        if (error) throw error;
        const result = Array.isArray(data) ? data[0] : data;
        if (!result?.reward) throw new Error("claim_daily 無回傳");
        if (result.already_claimed) {
          claimButton.textContent = "今天已簽到 ✓";
          return;
        }
        const account = applyReward(readAccount(), result.reward);
        account.claimedDaily = [...new Set([...(account.claimedDaily ?? []), result.claim_date])].slice(-30);
        progressStorage.setItem(accountKey, JSON.stringify(account));
        lastStatus = { claimedToday: true, streak: result.streak };
        // 揭曉隨機結果，確定後重載讓遊戲讀到新存檔
        overlay.querySelector("#daily-reveal").textContent =
          `🎉 簽到成功！${rewardText(result.reward)}`;
        detail.innerHTML = `<h3>今天領到</h3>` + previewRows({
          kafra: result.reward.kafra, dust: result.reward.dust,
          materials: result.reward.materials,
        }).map(rowHTML).join("") + Object.entries(result.reward.cards ?? {}).map(([id, qty]) =>
          rowHTML({ img: `./assets/cards/${id}.png`, icon: "🃏",
            label: BOSS_CARD_NAMES[id] ?? `卡片 ${id}`, qty })).join("") +
          (result.reward.gear ?? []).map(entry =>
            rowHTML({ img: `./assets/items/${entry.itemId}.png`, icon: "👑",
              label: `傳說${entry.slot ?? "裝備"} #${entry.itemId}（T${entry.tier ?? 2}）`,
              qty: entry.qty ?? 1 })).join("");
        claimButton.disabled = false;
        claimButton.textContent = "確定";
        claimButton.onclick = async () => { await progressStorage.flush(); location.reload(); };
      } catch (error) {
        console.error("Daily claim", error);
        claimButton.disabled = false;
        claimButton.textContent = "簽到失敗，點我重試";
      }
    };
    if (auto) popupShownFor = currentUser?.id ?? popupShownFor;
  }

  async function fetchStatus(user) {
    const today = taipeiDate();
    const { data: claims, error } = await client.from("daily_claims")
      .select("claim_date, streak").eq("user_id", user.id)
      .order("claim_date", { ascending: false }).limit(9);
    if (error) throw error;
    lastStatus = dailyStatus(claims, today);
    return lastStatus;
  }

  // 選完角色（進入廣場 lobby-ui 顯示）才自動跳出；還在選角畫面就等
  const lobbyVisible = () => {
    const lobby = document.getElementById("lobby-ui");
    return !!lobby && !lobby.classList.contains("hidden");
  };
  async function maybeAutoPopup(user) {
    if (!user || popupShownFor === user.id) return;
    try {
      const status = await fetchStatus(user);
      if (status.claimedToday) { popupShownFor = user.id; return; }
      const wait = setInterval(() => {
        if (popupShownFor === user.id) { clearInterval(wait); return; }
        if (lobbyVisible()) { clearInterval(wait); showPopup(status, { auto: true }); }
      }, 500);
      setTimeout(() => clearInterval(wait), 10 * 60_000);
    } catch (error) { console.error("Daily check", error); }
  }

  // 職員面板入口：節慶主持人／卡普拉職員對話框裡加「每日簽到」按鈕
  function injectNpcButton() {
    const dialog = document.getElementById("npc-dialog");
    const name = document.getElementById("npc-name")?.textContent ?? "";
    const options = document.getElementById("npc-options");
    if (!dialog || !options || dialog.classList.contains("hidden")) return;
    if (!/節慶主持人|卡普拉職員/.test(name)) return;
    if (options.querySelector("#daily-npc-btn")) return;
    const button = document.createElement("button");
    button.id = "daily-npc-btn";
    button.type = "button";
    button.className = "ro-btn";
    button.textContent = "🎁 每日簽到";
    button.onclick = async () => {
      if (!currentUser) { alert("每日簽到需要先雲端登入喔。"); return; }
      try { showPopup(await fetchStatus(currentUser)); }
      catch (error) { console.error("Daily npc", error); alert("簽到頁面讀取失敗，請稍後再試。"); }
    };
    options.appendChild(button);
  }
  const npcDialog = document.getElementById("npc-dialog");
  if (npcDialog) new MutationObserver(injectNpcButton)
    .observe(npcDialog, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });

  let fallbackTimer = 0;
  const schedule = user => {
    clearTimeout(fallbackTimer);
    fallbackTimer = setTimeout(() => void maybeAutoPopup(user), 3000);
  };
  window.addEventListener("ro-cloud-reconciled", () => {
    clearTimeout(fallbackTimer);
    void maybeAutoPopup(currentUser);
  });
  client.auth.onAuthStateChange((_event, session) => {
    currentUser = session?.user ?? null;
    if (currentUser) schedule(currentUser);
  });
  const { data } = await client.auth.getSession();
  currentUser = data.session?.user ?? null;
  if (currentUser) schedule(currentUser);
}

if (typeof window !== "undefined") {
  init().catch(error => console.error("Daily init", error));
}
