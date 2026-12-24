// 玩家交易（Supabase 非同步託管）：點朋友角色（南門選單 / 交易面板的朋友列表）
// 開交易視窗 → 下方倉庫一排十格點選，物品往上進交易項目（雙方各一欄直排、
// 超過高度捲動）→ 送出時先從自己存檔扣除託管；對方放回禮並接受後，
// 雙方各自領取（trades 表 claimed_at 條件更新防重複領，RLS + trigger 限制
// 狀態轉換，見 docs/trades.sql）。拒絕/取消/過期，送出者可領回託管物品。
// payload 格式同全服發放，另加 gearEntries（保留裝備詞綴/插卡的完整條目）：
// {kafra, dust, zeny, materials:{id:qty}, cards:{id:qty}, jewels:{id:qty},
// gearEntries:[inventoryEntry...]}
import { progressStorage } from "./save-storage.js?v=20261224cloud17";
const accountKey = "ro-survivors.account.v1";
const charactersKey = "ro-survivors.characters.v1";
const MATERIAL_NAMES = {
1010: "Phracon", 1011: "Emveretarcon", 984: "神之金屬", 985: "鋁",
25761: "節慶扭蛋球", 25764: "白蛇扭蛋球（白素貞）", 7620: "濃縮神之金屬", 7619: "濃縮鋁",
};
const readJSON = (key, fallback) => {
try { return JSON.parse((key === accountKey || key === charactersKey ? progressStorage : localStorage).getItem(key))?? fallback;} catch { return fallback;}
};
const isQty = value => Number.isSafeInteger(value) && value > 0 && value <= 1e9;
const esc = text => String(text?? "").replace(/[&<>"']/g,
ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[ch]));

// ---------- payload 工具 ----------
const STAT_LABELS = { atk: "攻擊", matk: "魔攻", def: "防禦", mdef: "魔防", hp: "HP", sp: "SP", str: "STR", agi: "AGI", vit: "VIT", int: "INT", dex: "DEX", luk: "LUK", crit: "暴擊", aspd: "攻速", hit: "命中", flee: "迴避" };
const statLabel = stat => STAT_LABELS[stat] ?? String(stat ?? "");
function describeGear(entry) {
  if (!entry) return "裝備";
  const lines = ["裝備 " + (entry.itemId ?? "")];
  if (entry.quality) lines.push("品質：" + entry.quality);
  if (entry.tier != null) lines.push("階級：T" + entry.tier);
  if (entry.refine) lines.push("強化：+" + entry.refine);
  if (entry.ilvl != null) lines.push("物品等級：" + entry.ilvl);
  if (entry.slot) lines.push("部位：" + entry.slot);
  const job = entry.job ?? entry.jobs ?? entry.reqJob ?? entry.jobReq;
  if (job) lines.push("職業限制：" + (Array.isArray(job) ? job.join("、") : job));
  for (const affix of entry.affixes ?? []) { if (!affix) continue; const value = affix.value != null ? (affix.value > 0 ? "+" : "") + affix.value : ""; lines.push(statLabel(affix.stat ?? affix.key ?? affix.type) + " " + value + (affix.skill ? "（" + affix.skill + "）" : "")); }
  const cards = (entry.cards ?? []).filter(Boolean);
  if (cards.length) lines.push("插卡：" + cards.join("、"));
  const jewels = (entry.jewels ?? []).filter(Boolean);
  if (jewels.length) lines.push("寶石：" + jewels.map(j => typeof j === "object" ? (j.id ?? JSON.stringify(j)) : j).join("、"));
  if (entry.safe) lines.push("安全強化：" + entry.safe);
  return lines.join("\n");
}
function describeStack(kind, id, qty) {
  const name = kind === "material" ? (MATERIAL_NAMES[id] ?? "素材 " + id) : kind === "card" ? "卡片 " + id : kind === "jewel" ? "寶石 " + id : String(id);
  const desc = String(id) === "25764" ? "白蛇扭蛋：開啟可抽白素貞相關獎勵" : String(id) === "25761" ? "節慶扭蛋：開啟可抽節慶獎勵" : "";
  return [name, "ID：" + id, qty != null ? "數量：" + qty : "", desc].filter(Boolean).join("\n");
}
function payloadRows(payload) {
const rows = [];
if (isQty(payload?.kafra)) rows.push({ icon: "🪙", label: "Kafra 點數", qty: payload.kafra});
if (isQty(payload?.dust)) rows.push({ icon: "✨", label: "Dust", qty: payload.dust});
if (isQty(payload?.zeny)) rows.push({ icon: "💰", label: "Zeny", qty: payload.zeny});
for (const [field, label, dir] of [
["materials", "素材", "items"], ["cards", "卡片", "cards"], ["jewels", "寶石", null],
]) {
const map = payload?.[field];
if (!map || typeof map!== "object" || Array.isArray(map)) continue;
for (const [id, qty] of Object.entries(map)) {
if (!/^[\w.-]{1,40}$/.test(id) || id === "__proto__" ||!isQty(qty)) continue;
const name = field === "materials"? (MATERIAL_NAMES[id]?? `素材 ${id}`)
: field === "cards"? `卡片 ${id}`: `寶石 ${id}`;
rows.push({ img: dir? `./assets/${dir}/${id}.png`: null, icon: "💎", label: name, qty, tip: describeStack(field === "materials" ? "material" : field === "cards" ? "card" : "jewel", id, qty)});
}
}
if (Array.isArray(payload?.gearEntries)) {
for (const entry of payload.gearEntries.slice(0, 50)) {
const itemId = Number(entry?.itemId);
if (!Number.isSafeInteger(itemId) || itemId <= 0) continue;
rows.push({
img: `./assets/items/${itemId}.png`, icon: "🗡️",
label: `裝備 ${itemId}（品質 ${entry.quality?? 0} / 階級 ${entry.tier?? 1}）`, qty: 1, tip: describeGear(entry),
});
}
}
return rows;
}
const payloadSummary = payload =>
payloadRows(payload).map(row => `${row.label} ×${row.qty}`).join("、") || "（無物品）";

// 從存檔扣除 payload；數量不足回傳錯誤訊息，成功回傳 null 並寫入 localStorage。
// 送出/接受前都以最新存檔重新驗證，避免倉庫畫面快照過期造成負數或複製。
function deductPayload(payload) {
const account = readJSON(accountKey, {});
account.kafra??= 0; account.dust??= 0;
account.materials??= {}; account.cards??= {}; account.jewels??= {};
account.inventory??= [];
for (const field of ["kafra", "dust", "zeny"]) {
if (payload[field] === undefined) continue;
if (!isQty(payload[field]) || (account[field]?? 0) < payload[field]) {
return `${field} 數量不足（目前 ${account[field]?? 0}）`;
}
}
for (const field of ["materials", "cards", "jewels"]) {
for (const [id, qty] of Object.entries(payload[field]?? {})) {
if (!isQty(qty) || (account[field][id]?? 0) < qty) return `${field} ${id} 數量不足`;
}
}
const gearUids = (payload.gearEntries?? []).map(entry => entry?.uid);
for (const uid of gearUids) {
if (!account.inventory.some(entry => entry?.uid === uid)) return "有裝備已不在倉庫，請重新選擇";
}
for (const field of ["kafra", "dust", "zeny"]) {
if (payload[field]) account[field] -= payload[field];
}
for (const field of ["materials", "cards", "jewels"]) {
for (const [id, qty] of Object.entries(payload[field]?? {})) {
account[field][id] -= qty;
if (account[field][id] <= 0) delete account[field][id];
}
}
if (gearUids.length) {
const drop = new Set(gearUids);
account.inventory = account.inventory.filter(entry =>!drop.has(entry?.uid));
}
progressStorage.setItem(accountKey, JSON.stringify(account));
return null;
}

// 把領到的 payload 套進存檔（清洗數量/裝備條目，uid 重新產生避免撞號）
function applyPayload(payload) {
const account = readJSON(accountKey, {});
account.kafra??= 0; account.dust??= 0;
account.materials??= {}; account.cards??= {}; account.jewels??= {};
account.inventory??= [];
for (const field of ["kafra", "dust", "zeny"]) {
if (isQty(payload?.[field])) account[field] = (account[field]?? 0) + payload[field];
}
for (const field of ["materials", "cards", "jewels"]) {
const map = payload?.[field];
if (!map || typeof map!== "object" || Array.isArray(map)) continue;
for (const [id, qty] of Object.entries(map)) {
if (!/^[\w.-]{1,40}$/.test(id) || id === "__proto__" ||!isQty(qty)) continue;
account[field][id] = (account[field][id]?? 0) + qty;
}
}
if (Array.isArray(payload?.gearEntries)) {
for (const entry of payload.gearEntries.slice(0, 50)) {
const itemId = Number(entry?.itemId);
if (!Number.isSafeInteger(itemId) || itemId <= 0) continue;
account.inventory.push({
...entry,
uid: `trade-${Date.now()}-${Math.floor(Math.random() * 1e9)}`,
itemId,
quality: Math.max(0, Math.min(5, Math.floor(Number(entry.quality)) || 0)),
tier: Math.max(1, Math.min(3, Math.floor(Number(entry.tier)) || 1)),
affixes: Array.isArray(entry.affixes)? entry.affixes.slice(0, 12): [],
cards: Array.isArray(entry.cards)? entry.cards.slice(0, 4): [],
isNew: true,
});
}
}
progressStorage.setItem(accountKey, JSON.stringify(account));
}

// ---------- 介面樣式（RO 米白 + 金邊 + 藍色標題，乾淨明亮） ----------
const STYLE = `
#ro-trade-overlay{position:fixed;inset:0;background:rgba(38,32,54,.55);z-index:99999;
display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;
font-family:Nunito,"PingFang TC","Microsoft JhengHei",sans-serif}
#ro-trade-box{background:linear-gradient(180deg,#fffdf6,#fff6e3);color:#4a3b28;width:min(880px,100%);
max-height:92dvh;display:flex;flex-direction:column;border:2px solid #c9a45c;border-radius:16px;
box-shadow:0 18px 50px rgba(0,0,0,.45),inset 0 0 0 1px #fff;overflow:hidden}
#ro-trade-box *{box-sizing:border-box}
.rt-head{display:flex;align-items:center;gap:10px;padding:12px 16px;color:#fff;
background:linear-gradient(180deg,#7ea6e8,#4a72c4);border-bottom:2px solid #c9a45c}
.rt-head b{font-size:18px;letter-spacing:2px;text-shadow:0 1px 2px rgba(0,0,0,.35)}
.rt-head.rt-sub{opacity:.9;font-size:13px}
.rt-head button{margin-left:auto}
.rt-body{padding:14px 16px;overflow:auto}
.rt-tabs{display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap}
.rt-tab{border:1px solid #d8c08a;background:#fff;color:#7a5c2e;border-radius:999px;
padding:5px 14px;font-weight:800;cursor:pointer;font-size:14px}
.rt-tab.on{background:linear-gradient(180deg,#ffe9a8,#f5cf6b);color:#5a430f;border-color:#c9a45c}
.rt-badge{background:#e05252;color:#fff;border-radius:999px;padding:0 7px;font-size:12px;margin-left:4px}
.rt-list{display:flex;flex-direction:column;gap:8px}
.rt-card{display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #ecd9ac;
border-radius:12px;padding:10px 12px;box-shadow:0 1px 3px rgba(122,92,46,.08)}
.rt-card.rt-grow{flex:1;min-width:0}
.rt-card.rt-name{font-weight:900;color:#3d5a99}
.rt-card.rt-items{font-size:13px;color:#7a6a4d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rt-empty{text-align:center;color:#a08c66;padding:26px 0;font-size:14px}
.rt-btn{border:1px solid #c9a45c;background:linear-gradient(180deg,#fff,#ffeec4);color:#6b4e14;
border-radius:10px;padding:6px 14px;font-weight:800;cursor:pointer;font-size:14px;white-space:nowrap}
.rt-btn:hover{filter:brightness(1.04)}
.rt-btn.primary{background:linear-gradient(180deg,#8fb4f0,#4a72c4);border-color:#3d5a99;color:#fff}
.rt-btn.gold{background:linear-gradient(180deg,#ffe9a8,#eebd4e);color:#5a430f}
.rt-btn.danger{background:#fff;border-color:#e0a3a3;color:#b03a3a}
.rt-btn:disabled{opacity:.45;cursor:default}
.rt-sides{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}
.rt-side{background:#fff;border:1px solid #ecd9ac;border-radius:12px;overflow:hidden;
display:flex;flex-direction:column}
.rt-side h4{margin:0;padding:8px 12px;font-size:14px;color:#3d5a99;
background:linear-gradient(180deg,#eef4ff,#dce9ff);border-bottom:1px solid #ecd9ac}
.rt-rows{overflow-y:auto;max-height:196px;min-height:96px;padding:6px}
.rt-row{display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:8px;font-size:14px}
.rt-row:nth-child(odd){background:#fff8e7}
.rt-row img{width:26px;height:26px;object-fit:contain}
.rt-row.rt-qty{margin-left:auto;font-weight:900;color:#b8860b}
.rt-row button{border:none;background:none;color:#c0564f;cursor:pointer;font-weight:900;padding:2px 4px}
.rt-hint{color:#a08c66;font-size:13px;text-align:center;padding:18px 6px}
.rt-warehouse{background:#fff;border:1px solid #ecd9ac;border-radius:12px;padding:10px}
.rt-warehouse h4{margin:0 0 8px;font-size:14px;color:#7a5c2e}
.rt-grid{display:grid;grid-template-columns:repeat(10,1fr);gap:6px;max-height:264px;overflow-y:auto;padding:2px}
.rt-cell{position:relative;aspect-ratio:1;border:1px solid #e6d3a3;border-radius:10px;background:#fffdf4;
cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;
padding:3px;transition:transform.08s,box-shadow.08s}
.rt-cell:hover{transform:translateY(-2px);box-shadow:0 4px 10px rgba(122,92,46,.18);border-color:#c9a45c}
.rt-cell img{width:62%;height:62%;object-fit:contain;pointer-events:none}
.rt-cell.rt-ic{font-size:22px;line-height:1;pointer-events:none}
.rt-cell.rt-lb{font-size:10px;color:#7a6a4d;max-width:100%;white-space:nowrap;overflow:hidden;
text-overflow:ellipsis;pointer-events:none}
.rt-cell.rt-n{position:absolute;right:3px;bottom:2px;font-size:11px;font-weight:900;color:#b8860b;
text-shadow:0 1px #fff;pointer-events:none}
.rt-cell.dim{opacity:.35;pointer-events:none}
.rt-foot{display:flex;gap:8px;justify-content:flex-end;padding:12px 16px;border-top:1px solid #ecd9ac;
background:#fffaf0;flex-wrap:wrap}
.rt-note{font-size:12px;color:#a08c66;margin-right:auto;align-self:center}
@media(max-width:640px){.rt-grid{grid-template-columns:repeat(10,1fr);gap:3px}
.rt-cell.rt-lb{display:none}.rt-sides{gap:8px}.rt-rows{max-height:150px}}
`;

async function init() {
const { getSupabaseClient} = await import("./standalone-supabase.js");
const client = await getSupabaseClient();
if (!client) return;

const style = document.createElement("style");
style.textContent = STYLE;
style.textContent += ".rt-tip{position:fixed;z-index:100000;pointer-events:none;max-width:min(320px,90vw);white-space:pre-line;background:rgba(20,16,12,.96);color:#f5e9d0;border:1px solid #c9a86a;border-radius:8px;padding:8px 10px;font-size:13px;line-height:1.5;box-shadow:0 6px 24px rgba(0,0,0,.5)}";
  document.head.append(style);
  // Hover/focus/tap tooltip for trade items (bag cells + both offer columns).
  if (!document.getElementById("ro-trade-tip")) {
    const tip = document.createElement("div"); tip.id = "ro-trade-tip"; tip.className = "rt-tip"; tip.style.display = "none"; document.body.append(tip);
    const showTip = el => { const text = el?.dataset?.tip; if (!text) return; tip.textContent = text; tip.style.display = "block"; const r = el.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(r.left, innerWidth - tip.offsetWidth - 8)) + "px"; tip.style.top = (r.bottom + tip.offsetHeight + 12 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - tip.offsetHeight - 6)) + "px"; };
    const hideTip = () => { tip.style.display = "none"; };
    document.addEventListener("mouseover", e => { const el = e.target.closest?.("#ro-trade-overlay [data-tip]"); if (el) showTip(el); });
    document.addEventListener("mouseout", e => { if (e.target.closest?.("#ro-trade-overlay [data-tip]")) hideTip(); });
    document.addEventListener("focusin", e => { const el = e.target.closest?.("#ro-trade-overlay [data-tip]"); if (el) showTip(el); });
    document.addEventListener("focusout", hideTip);
    document.addEventListener("click", e => { const el = e.target.closest?.("#ro-trade-overlay [data-tip]"); if (el) showTip(el); else hideTip(); });
  }

let user = null;
const myName = () => {
const characters = readJSON(charactersKey, []);
const best = Array.isArray(characters) && characters.length
? [...characters].sort((a, b) => (b.level?? 1) - (a.level?? 1))[0]: null;
return String(best?.name?? user?.email?.split("@")[0]?? "朋友").slice(0, 40);
};
const toast = text => {
const node = document.createElement("div");
node.textContent = text;
node.style.cssText = "position:fixed;right:16px;bottom:64px;z-index:99998;background:#fff8e7;" +
"color:#6b4e14;border:1px solid #c9a45c;border-radius:10px;padding:10px 14px;font-size:14px;" +
"box-shadow:0 4px 16px rgba(0,0,0,.35);font-weight:700";
document.body.append(node);
setTimeout(() => node.remove(), 6000);
};

// 交易按鈕（跟排行榜/GM 同一區），有邀請/待領取時顯示數量
let tradeButton = null;
const actions = document.getElementById("save-transfer-actions");
if (actions) {
tradeButton = document.createElement("button");
tradeButton.className = "ro-btn small";
tradeButton.type = "button";
tradeButton.textContent = "交易";
tradeButton.onclick = () => void openHome();
actions.append(tradeButton);
}

async function fetchTrades(light = false) {
if (!user) return [];
// badge 輪詢用輕量欄位（不抓 offer/counter payload）；開啟視窗才抓完整資料
const columns = light
? "id, from_user, to_user, from_name, status, offer_claimed_at, counter_claimed_at, expires_at, created_at"
: "*";
const { data, error} = await client.from("trades")
.select(columns)
.or(`from_user.eq.${user.id},to_user.eq.${user.id}`)
.order("created_at", { ascending: false}).limit(100);
if (error) throw error;
return data?? [];
}
const isExpired = trade => trade.expires_at && new Date(trade.expires_at) < new Date();
// 我可以領的：完成後對方的物品 / 被拒絕取消過期後領回自己的託管
function claimable(trade) {
if (trade.status === "completed") {
if (trade.to_user === user.id &&!trade.offer_claimed_at) return "offer";
if (trade.from_user === user.id &&!trade.counter_claimed_at) return "counter";
}
if (trade.from_user === user.id &&!trade.offer_claimed_at &&
(trade.status === "rejected" || trade.status === "cancelled" ||
(trade.status === "pending" && isExpired(trade)))) return "offer";
return null;
}

let notified = new Set();
let notifiedClaims = new Set();
let badgeRefreshing = false;
let lastBadgeRefreshAt = 0;
async function refreshBadge(notify = false, force = false) {
if (!user ||!tradeButton || badgeRefreshing) return;
// 節流：reconciled/auth/getSession/每分鐘 timer 會重複觸發，30 秒內只查一次
if (!force && Date.now() - lastBadgeRefreshAt < 30_000) return;
badgeRefreshing = true;
lastBadgeRefreshAt = Date.now();
try {
const trades = await fetchTrades(true);
const incoming = trades.filter(t => t.to_user === user.id && t.status === "pending" &&!isExpired(t));
const claims = trades.filter(t => claimable(t));
const count = incoming.length + claims.length;
tradeButton.textContent = count? `交易 (${count})`: "交易";
if (notify) {
for (const trade of incoming) {
if (!notified.has(trade.id)) {
notified.add(trade.id);
toast(`🤝 ${trade.from_name} 想跟你交易！點「交易」查看`);
}
}
const newClaims = claims.filter(trade => !notifiedClaims.has(trade.id));
if (newClaims.length) {
for (const trade of newClaims) notifiedClaims.add(trade.id);
toast(`🎁 有 ${claims.length} 筆交易物品待領取，點「交易」領取`);
}
}
} catch (error) { console.error("Trade badge", error);}
finally { badgeRefreshing = false;}
}

// ---------- 視窗骨架 ----------
function openOverlay(title, subtitle = "") {
document.getElementById("ro-trade-overlay")?.remove();
const overlay = document.createElement("div");
overlay.id = "ro-trade-overlay";
overlay.innerHTML = `<div id="ro-trade-box">
<div class="rt-head"><b>${esc(title)}</b><span class="rt-sub">${esc(subtitle)}</span>
<button class="rt-btn" data-close>✕ 關閉</button></div>
<div class="rt-body"></div><div class="rt-foot"></div></div>`;
overlay.querySelector("[data-close]").onclick = () => overlay.remove();
overlay.onclick = event => { if (event.target === overlay) overlay.remove();};
document.body.append(overlay);
return {
overlay,
body: overlay.querySelector(".rt-body"),
foot: overlay.querySelector(".rt-foot"),
close: () => overlay.remove(),
};
}
const needLogin = () => {
if (user) return false;
alert("交易需要先雲端登入（角色選擇畫面的「雲端登入」），對方也要雲端登入才能交易。");
return true;
};

// ---------- 首頁：朋友 / 邀請 / 送出 / 待領取 ----------
async function openHome(tab = "friends") {
if (needLogin()) return;
const view = openOverlay("🤝 玩家交易", "點朋友開始交易");
view.foot.innerHTML = `<span class="rt-note">送出時物品先託管扣除，對方接受後雙方領取；拒絕/取消/過期可領回。</span>`;
const render = async current => {
view.body.innerHTML = `<div class="rt-empty">讀取中…</div>`;
let trades = [], friends = [];
try {
trades = await fetchTrades();
if (current === "friends") {
const { data, error} = await client.from("leaderboard")
.select("user_id, name, job, title, level, job_level, power")
.order("power", { ascending: false}).limit(50);
if (error) throw error;
friends = (data?? []).filter(row => row.user_id!== user.id);
}
} catch (error) {
view.body.innerHTML = `<div class="rt-empty">讀取失敗（trades 表建好了嗎？）${esc(error.message?? "")}</div>`;
return;
}
const incoming = trades.filter(t => t.to_user === user.id && t.status === "pending" &&!isExpired(t));
const outgoing = trades.filter(t => t.from_user === user.id && t.status === "pending");
const claims = trades.filter(t => claimable(t));
const tabs = [["friends", "朋友"], ["incoming", `收到邀請${incoming.length? `<span class="rt-badge">${incoming.length}</span>`: ""}`],
["outgoing", "我送出的"], ["claims", `待領取${claims.length? `<span class="rt-badge">${claims.length}</span>`: ""}`]];
let html = `<div class="rt-tabs">${tabs.map(([key, label]) =>
`<button class="rt-tab ${key === current? "on": ""}" data-tab="${key}">${label}</button>`).join("")}</div><div class="rt-list">`;
if (current === "friends") {
html += friends.length? friends.map(row => `
<div class="rt-card"><div class="rt-grow">
<div class="rt-name">${row.title? ``: ""}${esc(row.name)}</div>
<div class="rt-items">${esc(row.job)} · Lv${row.level} / Job Lv${row.job_level}</div></div>
<button class="rt-btn gold" data-trade="${esc(row.user_id)}" data-name="${esc(row.name)}">🤝 交易</button>
</div>`).join("")
: `<div class="rt-empty">還沒有朋友上排行榜。朋友雲端登入後會出現在這裡，點名字就能交易。</div>`;
} else if (current === "incoming") {
html += incoming.length? incoming.map(trade => `
<div class="rt-card"><div class="rt-grow">
<div class="rt-name">${esc(trade.from_name)} 想跟你交易</div>
<div class="rt-items">對方給：${esc(payloadSummary(trade.offer))}</div></div>
<button class="rt-btn primary" data-respond="${trade.id}">查看 / 回禮</button>
</div>`).join(""): `<div class="rt-empty">沒有新的交易邀請。</div>`;
} else if (current === "outgoing") {
html += outgoing.length? outgoing.map(trade => `
<div class="rt-card"><div class="rt-grow">
<div class="rt-name">等 ${esc(trade.to_name)} 回應${isExpired(trade)? "（已過期，可領回）": ""}</div>
<div class="rt-items">我給：${esc(payloadSummary(trade.offer))}</div></div>
${isExpired(trade)
? `<button class="rt-btn gold" data-claim="${trade.id}">領回物品</button>`
: `<button class="rt-btn danger" data-cancel="${trade.id}">取消交易</button>`}
</div>`).join(""): `<div class="rt-empty">沒有送出中的交易。</div>`;
} else {
html += claims.length? claims.map(trade => {
const kind = claimable(trade);
const payload = kind === "offer"? trade.offer: trade.counter;
const from = trade.status === "completed"
? (kind === "offer"? trade.from_name: trade.to_name): "領回託管";
return `<div class="rt-card"><div class="rt-grow">
<div class="rt-name">來自 ${esc(from)} 的物品</div>
<div class="rt-items">${esc(payloadSummary(payload))}</div></div>
<button class="rt-btn gold" data-claim="${trade.id}">🎁 領取</button></div>`;
}).join(""): `<div class="rt-empty">沒有待領取的物品。</div>`;
}
view.body.innerHTML = html + `</div>`;
view.body.querySelectorAll("[data-tab]").forEach(btn =>
btn.onclick = () => void render(btn.dataset.tab));
view.body.querySelectorAll("[data-trade]").forEach(btn =>
btn.onclick = () => openCompose({ id: btn.dataset.trade, name: btn.dataset.name}));
view.body.querySelectorAll("[data-respond]").forEach(btn =>
btn.onclick = () => {
const trade = trades.find(t => t.id === btn.dataset.respond);
if (trade) openRespond(trade);
});
view.body.querySelectorAll("[data-cancel]").forEach(btn =>
btn.onclick = async () => {
if (!confirm("取消這筆交易？託管物品可領回。")) return;
const { error} = await client.from("trades")
.update({ status: "cancelled"}).eq("id", btn.dataset.cancel).eq("status", "pending");
if (error) { alert(`取消失敗：${error.message}`); return;}
void refreshBadge();
void render("claims");
});
view.body.querySelectorAll("[data-claim]").forEach(btn =>
btn.onclick = () => {
const trade = trades.find(t => t.id === btn.dataset.claim);
if (trade) void claimTrade(trade);
});
};
await render(tab);
}

// ---------- 倉庫 + 交易欄（送出/回禮共用） ----------
// staged: Map key -> {kind, id, qty, entry, label, img, icon}
function warehouseHTML() {
const account = readJSON(accountKey, {});
const cells = [];
const currency = [["kafra", "Kafra", "🪙"], ["dust", "Dust", "✨"], ["zeny", "Zeny", "💰"]];
for (const [field, label, icon] of currency) {
if ((account[field]?? 0) > 0) {
cells.push({ key: field, kind: field, label, icon, owned: account[field]});
}
}
for (const [field, dir, icon] of [["materials", "items", "⛏️"], ["cards", "cards", "🃏"], ["jewels", null, "💎"]]) {
for (const [id, qty] of Object.entries(account[field]?? {})) {
if (!(qty > 0)) continue;
const label = field === "materials"? (MATERIAL_NAMES[id]?? `素材 ${id}`)
: field === "cards"? `卡片 ${id}`: `寶石 ${id}`;
cells.push({ key: `${field}:${id}`, kind: field, id, label, icon,
img: dir? `./assets/${dir}/${id}.png`: null, owned: qty, tip: describeStack(field === "materials" ? "material" : field === "cards" ? "card" : "jewel", id, qty) });
}
}
for (const entry of account.inventory?? []) {
if (!entry?.uid ||!(Number(entry.itemId) > 0)) continue;
cells.push({ key: `gear:${entry.uid}`, kind: "gear", entry, owned: 1,
label: `裝備 ${entry.itemId} Q${entry.quality?? 0}/T${entry.tier?? 1}`,
img: `./assets/items/${entry.itemId}.png`, icon: "🗡️", tip: describeGear(entry) });
}
return cells;
}

function stagedPayload(staged) {
const payload = {};
for (const item of staged.values()) {
if (["kafra", "dust", "zeny"].includes(item.kind)) payload[item.kind] = item.qty;
else if (item.kind === "gear") (payload.gearEntries??= []).push(item.entry);
else (payload[item.kind]??= {})[item.id] = item.qty;
}
return payload;
}

// 左/右兩欄直排 + 下方倉庫十格一排；editable 欄點倉庫加入、點列移除
function tradeBoard(view, { leftTitle, leftPayload, rightTitle, rightHint}) {
const staged = new Map();
const cells = warehouseHTML();
view.body.innerHTML = `
<div class="rt-sides">
<div class="rt-side"><h4>${esc(leftTitle)}</h4><div class="rt-rows" data-left></div></div>
<div class="rt-side"><h4>${esc(rightTitle)}</h4><div class="rt-rows" data-right></div></div>
</div>
<div class="rt-warehouse"><h4>🎒 我的倉庫（點一下放入交易欄，一排十格）</h4>
<div class="rt-grid" data-grid></div></div>`;
const leftBox = view.body.querySelector("[data-left]");
const rightBox = view.body.querySelector("[data-right]");
const grid = view.body.querySelector("[data-grid]");
const rowHTML = (row, removeKey) => `
<div class="rt-row" tabindex="0" data-tip="${esc(row.tip ?? row.label)}">${row.img
? `<img src="${esc(row.img)}" alt="" onerror="this.outerHTML='<span>${row.icon}</span>'">`
: `<span>${row.icon}</span>`}
<span>${esc(row.label)}</span><span class="rt-qty">×${row.qty}</span>
${removeKey? `<button data-remove="${esc(removeKey)}" title="拿回一件">✕</button>`: ""}</div>`;
const render = () => {
const leftRows = leftPayload? payloadRows(leftPayload): null;
leftBox.innerHTML = leftRows
? (leftRows.length? leftRows.map(row => rowHTML(row)).join("")
: `<div class="rt-hint">（無物品）</div>`)
: staged.size
? [...staged.entries()].map(([key, item]) =>
rowHTML({ img: item.img, icon: item.icon, label: item.label, qty: item.qty, tip: item.tip}, key)).join("")
: `<div class="rt-hint">點下方倉庫的物品放進來</div>`;
rightBox.innerHTML = leftPayload
? (staged.size
? [...staged.entries()].map(([key, item]) =>
rowHTML({ img: item.img, icon: item.icon, label: item.label, qty: item.qty, tip: item.tip}, key)).join("")
: `<div class="rt-hint">${esc(rightHint?? "點下方倉庫放入回禮（也可以不放）")}</div>`)
: `<div class="rt-hint">${esc(rightHint?? "等對方確認時放入回禮")}</div>`;
grid.innerHTML = cells.length? cells.map(cell => {
const used = staged.get(cell.key)?.qty?? 0;
const left = cell.owned - used;
return `<button class="rt-cell ${left <= 0? "dim": ""}" data-cell="${esc(cell.key)}" data-tip="${esc(cell.tip ?? cell.label)}" title="${esc(cell.label)}">
${cell.img? `<img src="${esc(cell.img)}" alt="" onerror="this.outerHTML='<span class=rt-ic>${cell.icon}</span>'">`
: `<span class="rt-ic">${cell.icon}</span>`}
<span class="rt-lb">${esc(cell.label)}</span><span class="rt-n">${left}</span></button>`;
}).join(""): `<div class="rt-hint">倉庫是空的</div>`;
grid.querySelectorAll("[data-cell]").forEach(btn => btn.onclick = () => {
const cell = cells.find(c => c.key === btn.dataset.cell);
if (!cell) return;
const current = staged.get(cell.key);
if (["kafra", "dust", "zeny"].includes(cell.kind)) {
const input = prompt(`${cell.label} 要放多少？（目前 ${cell.owned}，已放 ${current?.qty?? 0}）`,
String(current?.qty?? ""));
if (input === null) return;
const qty = Math.floor(Number(input));
if (!Number.isSafeInteger(qty) || qty < 0 || qty > cell.owned) {
alert("數量不正確"); return;
}
if (qty === 0) staged.delete(cell.key);
else staged.set(cell.key, {...cell, qty});
} else if (cell.kind === "gear") {
if (current) staged.delete(cell.key);
else staged.set(cell.key, {...cell, qty: 1});
} else {
const qty = (current?.qty?? 0) + 1;
if (qty > cell.owned) return;
staged.set(cell.key, {...cell, qty});
}
render();
});
view.body.querySelectorAll("[data-remove]").forEach(btn => btn.onclick = () => {
const item = staged.get(btn.dataset.remove);
if (!item) return;
if (item.kind === "gear" || item.qty <= 1) staged.delete(btn.dataset.remove);
else staged.set(btn.dataset.remove, {...item, qty: item.qty - 1});
render();
});
};
render();
return { staged, payload: () => stagedPayload(staged)};
}

// ---------- 送出交易 ----------
function openCompose(target) {
if (needLogin()) return;
if (target.id === user.id) { alert("不能跟自己交易喔"); return;}
const view = openOverlay("🤝 交易", `與 ${target.name}`);
const board = tradeBoard(view, {
leftTitle: `🙋 我給 ${target.name} 的`, leftPayload: null,
rightTitle: `🎁 ${target.name} 的回禮`, rightHint: "等對方確認時放入回禮",
});
view.foot.innerHTML = `<span class="rt-note">送出後物品先從倉庫扣除託管，對方接受才完成；拒絕/取消/7 天過期可領回。</span>
<button class="rt-btn" data-back>返回</button>
<button class="rt-btn primary" data-send>送出交易邀請</button>`;
view.foot.querySelector("[data-back]").onclick = () => void openHome("friends");
view.foot.querySelector("[data-send]").onclick = async event => {
const payload = board.payload();
if (!payloadRows(payload).length) { alert("先點下方倉庫放至少一件物品"); return;}
if (!confirm(`跟 ${target.name} 交易：\n我給：${payloadSummary(payload)}\n送出後物品會先從倉庫扣除託管。確定嗎？`)) return;
event.target.disabled = true;
const before = progressStorage.getItem(accountKey);
const error = deductPayload(payload);
if (error) { alert(error); event.target.disabled = false; return;}
const { error: insertError} = await client.from("trades").insert({
from_user: user.id, to_user: target.id,
from_name: myName(), to_name: target.name, offer: payload,
});
if (insertError) {
progressStorage.setItem(accountKey, before); // 託管失敗，退回扣除
alert(`送出失敗，物品已退回倉庫：${insertError.message}`);
event.target.disabled = false;
return;
}
alert(`交易邀請已送給 ${target.name}！對方接受後，你可以在「交易 → 待領取」領回禮。`);
void refreshBadge();
void openHome("outgoing");
};
}

// ---------- 回應邀請（放回禮 / 接受 / 拒絕） ----------
function openRespond(trade) {
const view = openOverlay("🤝 交易邀請", `${trade.from_name} 想跟你交易`);
const board = tradeBoard(view, {
leftTitle: `🎁 ${trade.from_name} 給我的`, leftPayload: trade.offer,
rightTitle: "🙋 我的回禮",
});
view.foot.innerHTML = `<span class="rt-note">接受後雙方物品交換完成，你會直接領到對方的物品。</span>
<button class="rt-btn danger" data-reject>拒絕</button>
<button class="rt-btn" data-back>返回</button>
<button class="rt-btn primary" data-accept>接受交易</button>`;
view.foot.querySelector("[data-back]").onclick = () => void openHome("incoming");
view.foot.querySelector("[data-reject]").onclick = async () => {
if (!confirm(`拒絕 ${trade.from_name} 的交易？對方可以領回託管物品。`)) return;
const { error} = await client.from("trades")
.update({ status: "rejected"}).eq("id", trade.id).eq("status", "pending");
if (error) { alert(`拒絕失敗：${error.message}`); return;}
void refreshBadge();
void openHome("incoming");
};
view.foot.querySelector("[data-accept]").onclick = async event => {
const counter = board.payload();
if (!confirm(`接受交易？\n我收到：${payloadSummary(trade.offer)}\n我給：${payloadSummary(counter)}`)) return;
event.target.disabled = true;
const before = progressStorage.getItem(accountKey);
if (payloadRows(counter).length) {
const error = deductPayload(counter);
if (error) { alert(error); event.target.disabled = false; return;}
}
const { data, error} = await client.from("trades")
.update({ status: "completed", counter, completed_at: new Date().toISOString()})
.eq("id", trade.id).eq("status", "pending").select("id");
if (error ||!data?.length) {
progressStorage.setItem(accountKey, before); // 交易已被取消/過期，退回回禮
alert(`接受失敗，回禮已退回倉庫${error? `：${error.message}`: "（交易已失效）"}`);
event.target.disabled = false;
return;
}
// 完成後直接領對方物品（條件更新防重複）；領不到就留在待領取，不會遺失
await claimTrade({...trade, status: "completed", counter}, true);
};
}

// ---------- 領取（條件更新先標記，成功才套用，避免重複領） ----------
async function claimTrade(trade, silent = false) {
const kind = claimable(trade);
if (!kind) { if (!silent) alert("這筆已經領過了"); return;}
const column = kind === "offer"? "offer_claimed_at": "counter_claimed_at";
const payload = kind === "offer"? trade.offer: trade.counter;
const { data, error} = await client.from("trades")
.update({ [column]: new Date().toISOString()})
.eq("id", trade.id).is(column, null).select("id");
if (error ||!data?.length) {
alert(`領取失敗${error? `：${error.message}`: "（可能已在其他裝置領過）"}`);
void openHome("claims");
return;
}
applyPayload(payload);
const account = readJSON(accountKey, {});
account.claimedTrades = [...new Set([...(account.claimedTrades?? []), trade.id])];
progressStorage.setItem(accountKey, JSON.stringify(account));
alert(`領取成功！${payloadSummary(payload)}\n按確定後重新載入遊戲。`);
await progressStorage.flush(); location.reload();
}

// ---------- 南門：點玩家角色跳出的選單加「交易」 ----------
// 選單只有角色名，用排行榜名字對應 user_id；對方沒雲端登入/沒上榜就提示。
async function tradeByName(name) {
if (needLogin()) return;
try {
const { data, error} = await client.from("leaderboard")
.select("user_id, name").eq("name", name).limit(5);
if (error) throw error;
const rows = (data?? []).filter(row => row.user_id!== user.id);
if (!rows.length) {
alert(`${name} 還沒雲端登入（或還沒上排行榜），請對方先雲端登入、重新整理遊戲後再交易。`);
return;
}
if (rows.length > 1) {
alert(`排行榜有 ${rows.length} 位叫 ${name}，請從「交易 → 朋友」列表選正確的那位。`);
void openHome("friends");
return;
}
openCompose({ id: rows[0].user_id, name: rows[0].name});
} catch (error) {
alert(`查詢對方失敗：${error.message?? error}`);
}
}
let lastMenu = null;
let menuCheckScheduled = false;
new MutationObserver(() => {
if (menuCheckScheduled) return; // 節流：DOM 連續變動時 250ms 只檢查一次
menuCheckScheduled = true;
setTimeout(() => {
menuCheckScheduled = false;
const menu = document.getElementById("player-menu");
if (!menu) { lastMenu = null; return;}
if (menu === lastMenu) return; // 同一個選單已處理過
lastMenu = menu;
if (menu.querySelector("[data-ro-trade]")) return;
const name = menu.querySelector("b")?.textContent?.trim();
if (!name) return;
const button = document.createElement("button");
button.type = "button";
button.className = "ro-btn small";
button.textContent = "🤝 交易";
button.dataset.roTrade = "1";
button.onclick = () => { menu.remove(); void tradeByName(name);};
const close = [...menu.querySelectorAll("button")].at(-1);
if (close) close.before(button); else menu.append(button);
}, 250);
}).observe(document.body, { childList: true, subtree: true});

// ---------- 登入狀態 / 通知 ----------
const onUser = next => {
const changed = (next?.id?? null) !== (user?.id?? null);
user = next;
if (user) { if (changed) void refreshBadge(true, true);}
else if (tradeButton) tradeButton.textContent = "交易";
};
window.addEventListener("ro-cloud-reconciled", () => void refreshBadge(true));
client.auth.onAuthStateChange((_event, session) => onUser(session?.user?? null));
const { data} = await client.auth.getSession();
if (!user) onUser(data.session?.user?? null);
setInterval(() => {
if (document.visibilityState === "visible") void refreshBadge(true);
}, 60_000);
}

init().catch(error => console.error("Trade init", error));
export { payloadRows, deductPayload, applyPayload, describeGear, describeStack };
