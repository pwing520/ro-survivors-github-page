// 南門朋友專屬雲端存檔：接現有 Supabase saves，保留登入與自動同步。
// 不做本機存檔數值比對：朋友修改後可直接上傳，不還原、不擋上傳。
// 介面採上游雲端存檔面板樣式（左上已登入、右上存檔按鈕）。
const restoredMessageKey = "ro-cloud-restored-message"; const visibleEl = id => { const e = document.getElementById(id); return !!e && !e.hidden && e.getClientRects().length > 0; }; const inBattle = () => visibleEl("hud") || document.body.classList.contains("in-standalone-party-battle"); const inTown = () => visibleEl("lobby-ui"); const onCharSelect = () => visibleEl("charselect");

const amountOf = value => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const unwrapData = d => (d && d.data && typeof d.data === 'object' && (d.data['ro-survivors.account.v1'] || d.data['ro-survivors.characters.v1']) ? d.data : d); const accountOf = save => unwrapData(save?.data)?.["ro-survivors.account.v1"] ?? {};
const charactersOf = save => {
  const list = unwrapData(save?.data)?.[charactersKey];
  return Array.isArray(list) ? list : [];
};
const charactersKey = "ro-survivors.characters.v1";
// The character-select UI filters out entries without id/look (Tn in the
// main bundle), so a cloud character missing either shows as 0/15 even
// though the save holds it. Fill defaults instead of dropping it.
const normalizeCharacters = save => {
  let changed = false;
  charactersOf(save).forEach((c, i) => {
    if (!c || typeof c !== "object") return;
    if (!c.id) { c.id = `char-${i}-${c.name || "unnamed"}`; changed = true; }
    if (!c.look) { c.look = {}; changed = true; }
  });
  return changed;
};
import { progressStorage } from "./save-storage.js?v=20261224fix48"; import { savePrefix } from "./save-slots.js?v=20261224fix48";
/* fix49: 主 bundle 讀 plain account/characters；帳號槽(progressStorage)裝備合併進 plain，不切槽、不刪檔 */ setTimeout(()=>{return;try{const P=progressStorage,parse=s=>{try{return JSON.parse(s)}catch{return null}},accK='ro-survivors.account.v1',chrK='ro-survivors.characters.v1';let inv=new Map(),cards=new Map(),eq={},rich=null,plainAcc=parse(P.getItem(accK))||{},plainChr=parse(P.getItem(chrK))||[];const add=(m,a)=>{if(a&&typeof a==='object'&&!Array.isArray(a)){for(const [k,v] of Object.entries(a)){const n=Number(v&&typeof v==='object'?(v.count||v.qty||1):v)||0;if(n>0&&n>(Number(m.get(k))||0))m.set(k,n)}return}if(Array.isArray(a))for(const x of a){const k=x&&(x.uid||x.id)||JSON.stringify(x);if(!m.has(k)){const y=x&&typeof x==='object'?{...x}:x;if(y&&typeof y==='object')delete y.owner;m.set(k,y)}}};const scan=(get,keys)=>{for(const k of keys){if(k.endsWith(accK)){const a=parse(get(k));if(a){add(inv,a.inventory);add(cards,a.cards);if(!rich||(a.inventory||[]).length>(rich.inventory||[]).length)rich=a}}if(k.endsWith(chrK)){const cs=parse(get(k));if(Array.isArray(cs))for(const c of cs){if(c){add(inv,c.inventory);add(cards,c.cards);if(c.name&&c.equipped)eq[c.name]={...(eq[c.name]||{}),...Object.fromEntries(Object.entries(c.equipped).filter(([,v])=>v))}}}}}};scan(k=>P.getItem(k),P.keys());scan(k=>localStorage.getItem(k),Object.keys(localStorage));let changed=false;const chars=Array.isArray(plainChr)?plainChr:[];for(const c of chars){const e=eq[c.name];if(e&&JSON.stringify(c.equipped||{})!==JSON.stringify(e)){c.equipped={...Object.fromEntries(Object.entries(e).filter(([,v])=>v)),...Object.fromEntries(Object.entries(c.equipped||{}).filter(([,v])=>v))};changed=true}}const curInv=Array.isArray(plainAcc.inventory)?plainAcc.inventory:[];try{const d=document.createElement('div');d.textContent='fix56 sample='+JSON.stringify([...inv.values()][0])+' eqSample='+JSON.stringify(eq)+' inv='+inv.size+' curInv='+curInv.length+' changed='+changed+' eqKeys='+Object.keys(eq).length+' plainChr='+(Array.isArray(plainChr)?plainChr.length:typeof plainChr)+' plainEq='+(Array.isArray(plainChr)?plainChr.map(c=>Object.keys(c.equipped||{}).length).join(','):'')+' rich='+(rich?Object.keys(rich).join('|'):'null');d.style.cssText='display:none;position:fixed;left:8px;bottom:8px;z-index:99999;background:#000d;color:#7f7;padding:6px;font:12px monospace;max-width:90vw';document.body.appendChild(d)}catch(e){}if(inv.size>0||cards.size>0||Object.keys(eq).length){const acc={...(rich||{}),...plainAcc,kafra:Math.max(Number(plainAcc.kafra||0),Number(plainAcc.kafraPoints||0),Number(acc.kafra||0),Number(acc.kafraPoints||0)),dust:Math.max(Number(plainAcc.dust||0),Number(plainAcc.cardDust||0),Number(acc.dust||0),Number(acc.cardDust||0)),inventory:(()=>{const m=new Map(inv);add(m,plainAcc.inventory);return[...m.values()]})(),cards:(()=>{const m=new Map(cards);add(m,plainAcc.cards);const o={};for(const [k,v] of m){const n=Number(v&&typeof v==='object'?(v.count||v.qty||1):v)||0;if(n>0)o[k]=n}return o})() };const as=JSON.stringify(acc),cs=JSON.stringify(chars);P.setItem(accK,as);P.setItem(chrK,cs);Object.keys(localStorage).forEach(k=>{try{if(k.endsWith('ro-survivors.account.v1'))P.setItem(k,as);if(k.endsWith('ro-survivors.characters.v1'))P.setItem(k,cs)}catch(e){}});try{localStorage.setItem(accK,as)}catch{}try{localStorage.setItem(chrK,cs)}catch{}if(sessionStorage.getItem('ro-fix51-merge')!==String(inv.size)){sessionStorage.setItem('ro-fix51-merge',String(inv.size));void 0}}}catch{}},2500);const progressKeys = new Set([
  charactersKey,
  "ro-survivors.account.v1",
  "ro-survivors.pets.v1",
  "ro-survivors.achievements.v1",
  "ro-survivors.cosmetics.v1",
]);
const characterKey = /^ro-survivors\.(?:run|stages-seen)\.v1\.[\w-]{1,40}$/;
const isProgressKey = key => progressKeys.has(key) || characterKey.test(key);
const metaKey = "ro-survivors.cloud.v1"; const restorePendingKey = "ro-survivors.standalone.restore-pending.v1"; const restoredAfter = clearedAt => { try { const at = Number(localStorage.getItem(restorePendingKey) || 0); const cleared = Date.parse(clearedAt || ""); return at > 0 && (!Number.isFinite(cleared) || at > cleared); } catch { return false; } }; globalThis.window?.addEventListener?.("ro-local-save-replaced", () => { try { const importedAt = String(Date.now()); localStorage.setItem(restorePendingKey, importedAt); localStorage.setItem("ro-cloud-import-pending", importedAt); } catch {} setTimeout(() => { try { void reconcileOnce(); } catch {} }, 0); });

// 多裝置多角色：舊裝置上傳時，雲端若有本機沒有的角色（另一裝置新練），
// 合併保留那些角色（及其 run/stages-seen）再上傳，避免整包覆蓋讓角色消失。
// 只補雲端獨有角色，不改本機帳號資產；回傳 null 表示無需合併。
function mergeCloudOnlyCharacters(local, cloud) {
  if (!cloud?.data) return null;
  const localCharacters = charactersOf(local);
  const localIds = new Set(localCharacters.map(c => String(c?.id ?? c?.name ?? "")));
  const missing = charactersOf(cloud).filter(c => {
    const id = String(c?.id ?? c?.name ?? "");
    return id && !localIds.has(id);
  });
  const la=accountOf(local),ca=accountOf(cloud);const cardMap=c=>{const m={};if(Array.isArray(c))c.forEach(x=>{const id=typeof x==='string'?x:(x&&(x.id||x.cardId));if(id)m[id]=(m[id]||0)+Number((x&&x.count)||1)});else if(c&&typeof c==='object')Object.entries(c).forEach(([k,v])=>m[k]=Number(v&&typeof v==='object'?(v.count||v.qty||1):v)||0);return m};const mergedCards=cardMap(la.cards);Object.entries(cardMap(ca.cards)).forEach(([k,v])=>mergedCards[k]=Math.max(mergedCards[k]||0,v));const invMap=new Map();const ik=x=>String((x&&(x.uid||x.id||x.itemId))||JSON.stringify(x));(Array.isArray(la.inventory)?la.inventory:[]).forEach(x=>invMap.set(ik(x),x));(Array.isArray(ca.inventory)?ca.inventory:[]).forEach(x=>{if(!invMap.has(ik(x)))invMap.set(ik(x),x)});const mergedAccount={...la,cards:mergedCards,inventory:[...invMap.values()]};for(const f of ['kafraPoints','kafra','cardDust','dust'])if(ca[f]!=null)mergedAccount[f]=Math.max(Number(la[f]||0),Number(ca[f]||0));const richer=JSON.stringify(mergedAccount)!==JSON.stringify(la);if(!missing.length&&!richer)return null;
  const data = { ...local.data, [charactersKey]: [...localCharacters, ...missing], 'ro-survivors.account.v1': mergedAccount };
  for (const character of missing) {
    const id = String(character?.id ?? "");
    if (!id) continue;
    for (const kind of ["run", "stages-seen"]) {
      const key = "ro-survivors." + kind + ".v1." + id;
      if (!(key in data) && key in cloud.data) data[key] = cloud.data[key];
    }
  }
  return { save: { ...local, data }, added: missing.length };
}

// fix69: 兩邊都變更時合併，不讓舊雲端整包覆蓋較新本機（城鎮配點/天賦/裝備/插卡）。
// 同角色以本機為準（剛改的配點），但雲端非空裝備槽補本機空槽；帳號卡片/背包聯集取最大，貨幣取最大。
// fix72: same-character winner by build stamp (_syncAt from panel writes),
// then richness counting inserted cards/talents/gear. Blind local-wins let
// a plain copy already overwritten by the old account doc beat the newer
// cloud build; blind cloud-wins would revert a fresh town re-spec.
const charRich = c => { if (!c || typeof c !== "object") return -1; let n = (c.level || 0) * 100000 + (c.jobLevel || 0) * 1000;
  for (const v of Object.values(c.equipped || {})) { if (!v) continue; n += 10;
    if (typeof v === "object") n += (Array.isArray(v.cards) ? v.cards.filter(Boolean).length : 0) * 25 + (v.refine || 0) * 3 + (v.ilvl || 0) + (Array.isArray(v.affixes) ? v.affixes.length * 2 : 0); }
  for (const v of Object.values(c.talents || {})) n += (Number(v) || 0) * 5;
  for (const v of Object.values(c.stats || c.attributes || {})) n += Number(v) || 0;
  if (c.spec != null) n += 10; if (c.secondarySpec != null) n += 10; return n; };
function mergeSaves(local, cloud) {
  if (!cloud?.data) return local;
  const cloudChars = new Map(charactersOf(cloud).map(c => [String(c?.id ?? c?.name ?? ""), c]));
  const seen = new Set();
  const chars = charactersOf(local).map(c => {
    const id = String(c?.id ?? c?.name ?? ""); seen.add(id);
    const other = cloudChars.get(id);
    if (!other) return c;
    const ls = c._syncAt || 0, cs = other._syncAt || 0;
    const winner = ls > cs ? c : cs > ls ? other : (charRich(c) >= charRich(other) ? c : other);
    const loser = winner === c ? other : c;
    const equipped = { ...(loser.equipped || {}) };
    for (const [slot, item] of Object.entries(winner.equipped || {})) if (item) equipped[slot] = item;
    const merged = { ...loser, ...winner, equipped };
    if (c.gmSpecUnlock || other.gmSpecUnlock) { merged.gmSpecUnlock = true; if (![0,1,2].includes(merged.spec)) merged.spec = 1; const used=[merged.spec]; merged.secondarySpec=[0,1,2].find(b=>!used.includes(b)); used.push(merged.secondarySpec); merged.tertiarySpec=[0,1,2].find(b=>!used.includes(b)); }
    return merged;
  });
  for (const c of charactersOf(cloud)) {
    const id = String(c?.id ?? c?.name ?? "");
    if (id && !seen.has(id)) chars.push(c);
  }
  const base = mergeCloudOnlyCharacters({ ...local, data: { ...local.data, [charactersKey]: chars } }, cloud);
  const data = { ...(base ? base.save.data : local.data), [charactersKey]: chars };
  const la = accountOf(local), ca = accountOf(cloud);
  const account = { ...ca, ...(data["ro-survivors.account.v1"] || la) };
  for (const f of ["claimedGrants", "claimedTrades", "claimedDaily"])
    account[f] = [...new Set([...(la[f] ?? []), ...(ca[f] ?? [])])];
  data["ro-survivors.account.v1"] = account;
  // fix80: 外觀 owned 與染色 dyes 聯集，舊雲端不洗掉全解鎖
  const cosL = local.data["ro-survivors.cosmetics.v1"] || {}, cosC = cloud.data["ro-survivors.cosmetics.v1"] || {};
  data["ro-survivors.cosmetics.v1"] = { ...cosC, ...cosL, owned: [...new Set([...(cosL.owned ?? []), ...(cosC.owned ?? [])])], worn: { ...(cosC.worn || {}), ...(cosL.worn || {}) } };
  const achL = local.data["ro-survivors.achievements.v1"] || {}, achC = cloud.data["ro-survivors.achievements.v1"] || {};
  data["ro-survivors.achievements.v1"] = { ...achC, ...achL, dyes: [...new Set([...(achL.dyes ?? []), ...(achC.dyes ?? [])])] };
  for (const [k, v] of Object.entries(cloud.data)) if (!(k in data)) data[k] = v;
  return { ...local, data };
}

function readProgress() {
  const entries = new Map();
  for (const key of progressStorage.keys()) {
    const prefix = savePrefix(); const plain = key.startsWith("ro-survivors.slot.v1:") ? null : key.startsWith(prefix) ? key.slice(prefix.length) : null; if (plain && isProgressKey(plain)) entries.set(plain, progressStorage.getItem(key));
  }
  return entries;
}

function makeSave(entries) {
  const data = Object.fromEntries([...entries].map(([key, value]) => { try { return [key, JSON.parse(value)]; } catch { return [key, value]; } }));
  data[charactersKey] ??= [];
  return { format: "ro-survivors-save", version: 1, exportedAt: new Date().toISOString(), data };
}

// 穩定序列化：物件 key 排序後再 hash。雲端 jsonb 不保留 key 順序，
// 本機 localStorage 的 key 順序也會隨寫入次序改變；若直接 JSON.stringify
// 比對，內容相同也會 hash 不同，導致每次登入都誤判「兩邊不同」而還原/reload。
function stableStringify(value) {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map(key => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}
function hashText(text) {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  return String(hash);
}
function hashSave(save) {
  return hashText(stableStringify(save.data));
}
// 未 parse 的原始字串 hash：每分鐘自動上傳先用這個便宜比對，
// 沒變就直接跳過 JSON.parse 全存檔 + 穩定序列化 + 查詢。
function hashEntries(entries) {
  // fix99: hash incrementally; concatenating a multi-MB save into one
  // string every checkpoint tick stalled the main thread.
  let hash = 5381;
  const mix = text => { for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0; };
  for (const key of [...entries.keys()].sort()) { mix(key); mix("\0"); mix(entries.get(key) ?? ""); mix("\0"); }
  return String(hash);
}
// 空存檔（無角色、無貨幣/素材/卡片/裝備）：與另一邊不同時自動讓有資料的一邊勝出，
// 不跳確認視窗（新裝置登入、剛創帳號只有稱號等情況）。
function isEmptySave(save) {
  const account = accountOf(save);
  const emptyMap = map => !map || typeof map !== "object" || Object.keys(map).length === 0;
  return charactersOf(save).length === 0
    && !amountOf(account.kafra) && !amountOf(account.dust)
    && emptyMap(account.materials) && emptyMap(account.cards) && emptyMap(account.jewels)
    && !(Array.isArray(account.inventory) && account.inventory.length);
}
// 時間戳一律正規化成 ISO 再比：本機寫入用 toISOString()（...Z），
// PostgREST 回傳 timestamptz 是 ...+00:00，字串不同但同一時刻，
// 直接比字串會永遠誤判雲端有變更 → 還原 + reload 迴圈。
const normalizeTime = value => {
  const time = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(time) ? new Date(time).toISOString() : value;
};

// fix72 diagnostic badge: local hash, cloud/meta hash, last sync source.
function syncDiag(src, cloudHash, cloudSave, localHash) {
  try {
    const localSave = localHash ? null : makeSave(readProgress());
    const local = localHash ?? hashSave(localSave);
    const brief = save => charactersOf(save).map(c => { const cards = Object.values(c.equipped||{}).reduce((n,v)=>n+(v&&Array.isArray(v.cards)?v.cards.filter(Boolean).length:0),0); const tal = Object.values(c.talents||{}).reduce((n,v)=>n+(Number(v)||0),0); return `${c.name||"?"}:spec${c.spec??"-"}/${c.secondarySpec??"-"} tal${tal} cards${cards} sync${c._syncAt||0}`; }).join(" ");
    const meta = readMeta();
    window.__roSyncDiag = { src, at: new Date().toISOString(), local, cloudHash: cloudHash ?? meta.hash ?? null, meta, localBrief: brief(cloudSave ?? localSave), cloudBrief: cloudSave ? brief(cloudSave) : null };
    const b = document.getElementById("ro-fix99-badge")||document.getElementById("ro-fix98-badge")||document.getElementById("ro-fix94-badge")||document.getElementById("ro-fix93-badge")||document.getElementById("ro-fix92-badge")||document.getElementById("ro-fix91-badge")||document.getElementById("ro-fix90-badge")||document.getElementById("ro-fix89-badge")||document.getElementById("ro-fix88-badge")||document.getElementById("ro-fix74-badge") || document.getElementById("ro-fix73-badge");
    if (b) b.textContent = `fix99 L:${local.slice(0, 6)} C:${String(cloudHash ?? meta.hash ?? "?").slice(0, 6)} ${src} ${brief(cloudSave ?? localSave)}`;
  } catch {}
}
function readMeta() {
  try { return JSON.parse(localStorage.getItem(metaKey)) ?? {}; } catch { return {}; }
}
function writeMeta(meta) {
  try { localStorage.setItem(metaKey, JSON.stringify(meta)); } catch {}
}

function backupLocal() {
  const save = makeSave(readProgress());
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ro-survivors-backup-${save.exportedAt.replace(/[:.]/g, "-")}.json`;
  link.hidden = true;
  document.body.appendChild(link);
  try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000); }
}

function applySave(save) {
  if (!save || save.format !== "ro-survivors-save" || save.version !== 1 || !save.data) {
    throw new Error("Invalid cloud save");
  }
  normalizeCharacters(save);  const previous = readProgress();
  const next = new Map(Object.entries(save.data)
    .filter(([key]) => isProgressKey(key))
    .map(([key, value]) => [key, JSON.stringify(value)]));
  const changed = new Set([...previous.keys(), ...next.keys()]
    .filter(key => previous.get(key) !== next.get(key)));
  try {
    for (const key of changed) progressStorage.removeItem(savePrefix() + key);
    for (const key of changed) if (next.has(key)) progressStorage.setItem(savePrefix() + key, next.get(key)); try { localStorage.setItem(savePrefix() + key, next.get(key)); } catch {}
  } catch (error) {
    for (const key of changed) progressStorage.removeItem(savePrefix() + key);
    for (const key of changed) if (previous.has(key)) progressStorage.setItem(savePrefix() + key, previous.get(key));
    throw error;
  }
}

async function init() {
  const restoredMessage = sessionStorage.getItem(restoredMessageKey);
  if (restoredMessage) {
    sessionStorage.removeItem(restoredMessageKey);
    alert(restoredMessage);
  }
  const actions = document.getElementById("save-transfer-actions");
  if (!actions) return;
  const { getSupabaseClient } = await import("./standalone-supabase.js?v=20261224supa2");
  const client = await getSupabaseClient();
  if (!client) return;

  const status = document.createElement("span");
  status.id = "cloud-save-status";
  status.style.marginLeft = "8px";
  const loginButton = document.createElement("button");
  loginButton.className = "ro-btn small";
  loginButton.type = "button";
  loginButton.textContent = "雲端登入";
  const uploadButton = document.createElement("button");
  uploadButton.className = "ro-btn small";
  uploadButton.type = "button";
  uploadButton.textContent = "上傳雲端";
  const downloadButton = document.createElement("button");
  downloadButton.className = "ro-btn small";
  downloadButton.type = "button";
  downloadButton.textContent = "下載雲端";
  const logoutButton = document.createElement("button");
  logoutButton.className = "ro-btn small";
  logoutButton.type = "button";
  logoutButton.textContent = "登出雲端";
  const setPasswordButton = document.createElement("button");
  setPasswordButton.className = "ro-btn small";
  setPasswordButton.type = "button";
  setPasswordButton.textContent = "設定密碼";
  actions.append(loginButton, uploadButton, downloadButton, setPasswordButton, logoutButton, status);
  // 上游雲端存檔面板樣式：左上已登入、右上存檔按鈕，面板接現有 Supabase saves。
  const cloudIdentity = document.createElement("div");
  cloudIdentity.id = "standalone-cloud-identity";
  cloudIdentity.style.cssText = "position:fixed;left:10px;top:10px;z-index:9998;background:rgba(20,24,40,.88);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:8px;padding:6px 10px;font-size:13px;max-width:46vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap";
  cloudIdentity.textContent = "未登入";
  loginButton.id = "standalone-cloud-open";
  loginButton.style.cssText = "position:fixed;right:10px;top:54px;z-index:9998";
  const cloudPanel = document.createElement("div");
  cloudPanel.id = "standalone-cloud-panel";
  cloudPanel.hidden = true;
  cloudPanel.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:12px;box-sizing:border-box";
  cloudPanel.innerHTML = `<div class="ro-window" role="dialog" aria-modal="true" aria-label="雲端存檔" style="width:min(560px,96vw);max-height:92vh;overflow:auto;padding:16px;box-sizing:border-box">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h2 style="margin:0">雲端存檔</h2><button type="button" class="ro-btn small" data-cloud-close>關閉</button></div>
    <section data-cloud-section="settings"><h3>設定</h3><p data-cloud-email></p><span data-cloud-password-slot></span></section>
    <section data-cloud-section="player-id"><h3>設定玩家ID</h3><input data-cloud-player-id maxlength="32" placeholder="玩家ID" style="max-width:220px"> <button type="button" class="ro-btn small" data-cloud-player-save>儲存玩家ID</button></section>
    <section data-cloud-section="friends"><h3>好友</h3><div data-cloud-friends>載入中…</div></section>
    <section data-cloud-section="history"><h3>雲端歷史備份</h3><div data-cloud-history>載入中…</div></section>
    <section data-cloud-section="backup-time"><h3>雲端備份時間</h3><div data-cloud-backup-time>—</div></section>
    <section data-cloud-section="auto-sync"><h3>自動同步狀態</h3><div data-cloud-sync>自動同步已啟用（登入後每 30 分鐘（戰鬥中不驗證不上傳，結算回城鎮上傳）檢查，離開頁面時也會同步）</div><span data-cloud-status-slot></span></section>
    <div data-cloud-footer style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px"></div></div>`;
  cloudPanel.style.display = "none";
  const cloudRefreshButton = document.createElement("button");
  cloudRefreshButton.type = "button"; cloudRefreshButton.className = "ro-btn small"; cloudRefreshButton.textContent = "重新整理";
  setPasswordButton.textContent = "更改密碼";
  logoutButton.textContent = "登出";
  downloadButton.textContent = "還原雲端備份";
  uploadButton.textContent = "備份這台裝置";
  cloudPanel.querySelector("[data-cloud-password-slot]").append(setPasswordButton);
  cloudPanel.querySelector("[data-cloud-status-slot]").append(status);
  cloudPanel.querySelector("[data-cloud-footer]").append(logoutButton, cloudRefreshButton, downloadButton, uploadButton);
  document.body.append(cloudIdentity, loginButton, cloudPanel);
  function closeCloudPanel() { cloudPanel.hidden = true; cloudPanel.style.display = "none"; }
  async function refreshCloudPanel() {
    const emailEl = cloudPanel.querySelector("[data-cloud-email]");
    const playerInput = cloudPanel.querySelector("[data-cloud-player-id]");
    const friendsEl = cloudPanel.querySelector("[data-cloud-friends]");
    const historyEl = cloudPanel.querySelector("[data-cloud-history]");
    const backupTimeEl = cloudPanel.querySelector("[data-cloud-backup-time]");
    emailEl.textContent = user ? (user.email || "") : "尚未登入";
    playerInput.value = (user && user.user_metadata && user.user_metadata.player_id) || "";
    if (!user) { friendsEl.textContent = "登入後顯示好友"; historyEl.textContent = "登入後顯示雲端備份"; backupTimeEl.textContent = "—"; return; }
    try {
      const cloud = await fetchCloud();
      if (cloud && cloud.updated_at) {
        const when = new Date(cloud.updated_at).toLocaleString();
        const chars = charactersOf(cloud.data).length; // cloud.data is the save object; characters live at cloud.data.data[charactersKey]
        backupTimeEl.textContent = when;
        const localChars = charactersOf(makeSave(readProgress()));
      historyEl.textContent = "雲端備份 " + when + " · 角色 " + chars + " 個 · 本機 " + localChars.length + " 個" + (new URLSearchParams(location.search).has("diag") ? " [" + localChars.map(c => (c.name || "?") + ":id=" + Boolean(c.id) + ",look=" + Boolean(c.look)).join(", ") + "] ls=" + (localStorage.getItem(charactersKey)||"").length + " ps=" + String(progressStorage.getItem(charactersKey)||"").length + " prefix=" + JSON.stringify(savePrefix()) + " err=" + (localStorage.getItem("ro-diag-error") || "") : "");
      } else { backupTimeEl.textContent = "尚無雲端備份"; historyEl.textContent = "尚無雲端備份"; }
    } catch (error) { historyEl.textContent = "雲端備份讀取失敗：" + (error.message || error); }
    try {
      const { data, error } = await client.from("leaderboard").select("name,job,level,power").order("power", { ascending: false }).limit(20);
      if (error) throw error;
      friendsEl.textContent = data && data.length ? data.map(row => row.name + "（" + (row.job || "") + " Lv." + (row.level ?? "?") + "）").join("、") : "尚無好友資料";
    } catch { friendsEl.textContent = "尚無好友資料"; }
  }
  function openCloudPanel() { cloudPanel.hidden = false; cloudPanel.style.display = "flex"; refreshCloudPanel(); }
  cloudPanel.querySelector("[data-cloud-close]").onclick = closeCloudPanel;
  cloudPanel.addEventListener("click", event => { if (event.target === cloudPanel) closeCloudPanel(); });
  cloudRefreshButton.onclick = async () => { setStatus("重新整理中…"); await refreshCloudPanel(); setStatus(user ? "已登入：" + (user.email || "") : "尚未登入"); };
  cloudPanel.querySelector("[data-cloud-player-save]").onclick = async () => {
    if (!user) return;
    const playerId = cloudPanel.querySelector("[data-cloud-player-id]").value.trim();
    const { data, error } = await client.auth.updateUser({ data: { player_id: playerId } });
    if (error) { alert("玩家ID儲存失敗：" + error.message); return; }
    user = data.user || user; render(); alert("玩家ID已儲存");
  };


  let user = null;
  let busy = false;
  let lastRawHash = null; // 上次已同步的原始存檔 hash（自動上傳便宜比對用）
  let reconcilePromise = null;
  let reconciledUserId = null;
  const setStatus = text => { status.textContent = text; };
  // Fork fix: the fixed save button must not cover battle, duplicate the native
  // character-select cloud button, or overlap Discord / quick-party controls.
  const elementVisible = (el) => !!el && !el.hidden && !el.classList.contains("hidden") && el.getClientRects().length > 0;
  const updateSaveButton = () => {
    const hud = document.getElementById("hud");
    const lobby = document.getElementById("lobby-ui");
    const splash = document.getElementById("splash");
    const charselect = document.getElementById("charselect");
    const inBattle = document.body.classList.contains("in-standalone-party-battle") || (elementVisible(hud) && hud.classList.contains("has-battle-controls")) || (elementVisible(hud) && !elementVisible(lobby) && !elementVisible(splash) && !elementVisible(charselect));
    if (inBattle || elementVisible(charselect)) { loginButton.hidden = true; if (inBattle) panel.hidden = true; return; }
    loginButton.hidden = false;
    let top = 54;
    for (const selector of [".sp-top-links", "#lobby-place", "#lobby-quick"]) { const el = document.querySelector(selector); if (!elementVisible(el)) continue; const rect = el.getBoundingClientRect(); if (rect.right > window.innerWidth - 240 && rect.bottom >= top - 8) top = Math.max(top, Math.ceil(rect.bottom) + 8); }
    loginButton.style.top = top + "px";
  };
  // fix69 checkpoint: 城鎮/選角改素質天賦裝備插卡後，偵測存檔變更就防抖上傳，
  // 不等 5 分鐘定時或離開頁面，避免重載時被舊雲端覆蓋。戰鬥中不上傳。
  let checkpointTimer = null, checkpointHash = null;
  setInterval(() => {
    if (!user || busy || inBattle() || document.visibilityState !== "visible") return;
    if (!inTown() && !onCharSelect()) return;
    const rawHash = hashEntries(readProgress());
    if (rawHash === lastRawHash || rawHash === checkpointHash) return;
    checkpointHash = rawHash;
    clearTimeout(checkpointTimer);
    checkpointTimer = setTimeout(() => { checkpointHash = null; void upload(false); }, 2500);
  }, 15000); // fix99: full-save hash+upload every 4s lagged large saves
  window.addEventListener("pagehide", () => { if (user && !inBattle()) void upload(false); });
  setInterval(updateSaveButton, 1000); let fix63WasBattle = false; setInterval(() => { const b = inBattle(); if (fix63WasBattle && !b && (inTown() || onCharSelect())) setTimeout(() => void upload(false), 2500); fix63WasBattle = b; }, 1000); setInterval(() => { if (!inBattle()) void upload(false); }, 300000);
  window.addEventListener("resize", updateSaveButton);
  const render = () => {
    updateSaveButton(); loginButton.textContent = user ? "存檔" : "登入"; cloudIdentity.textContent = user ? "已登入：" + (user.email || "") : "未登入";
    uploadButton.hidden = downloadButton.hidden = logoutButton.hidden = setPasswordButton.hidden = !user;
    if (user) setStatus(`雲端：${user.email ?? ""}`);
    else setStatus("");
  };

  async function fetchCloud() {
    const { data, error } = await client.from("saves")
      .select("data, updated_at").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    return data;
  }
  // trades（完成後領對方物品、拒絕/取消/過期領回託管），合計 payload。
  // 領取記錄在伺服器（grant_claims / trades.claimed_at），玩家改不了；
  // 查不到就當 0（門檻本身寬鬆）。

  // knownCloud: reconcile 已抓好的雲端列（null = 雲端還沒有存檔）；undefined = 自己抓
  async function upload(manual, knownCloud) { if (!manual && inBattle()) return false; const importPending = (() => { try { return !!localStorage.getItem("ro-cloud-import-pending"); } catch { return false; } })();
    if (!user || busy) return false;
    busy = true;
    try {
      const entries = readProgress();
      const rawHash = hashEntries(entries);
      if (!manual && !importPending && rawHash === lastRawHash) return true; // 存檔沒變，連 parse 都跳過
      const save = makeSave(entries);
      const hash = hashSave(save);
      if (!manual && !importPending && readMeta().hash === hash) { lastRawHash = rawHash; return true; }
      let saveToUpload = save;
    let preservedCharacters = 0;
    {
      const cloud = knownCloud === undefined ? await fetchCloud().catch(() => null) : knownCloud;
      if(isEmptySave(save)&&cloud&&!isEmptySave(cloud.data))return false;
      if (!importPending && !inBattle() && !inTown() && cloud && accountOf(cloud.data).gmClearedAt && normalizeTime(readMeta().cloudUpdatedAt) !== normalizeTime(cloud.updated_at)) {
        applySave(cloud.data);
        writeMeta({ hash: await hashSave(cloud.data), cloudUpdatedAt: cloud.updated_at });
        sessionStorage.setItem(restoredMessageKey, "你的存檔已被管理員清除，已還原成空存檔。");
        await progressStorage.flush(); location.reload();
        return false;
      }
      // 多裝置：雲端自上次同步後被另一裝置更新，且有本機沒有的角色時，
      // 上傳前合併保留，避免舊裝置整包覆蓋讓新角色消失（驗證已先以本機存檔通過）。
      if (!importPending && cloud && normalizeTime(readMeta().cloudUpdatedAt) !== normalizeTime(cloud.updated_at)) {
        // fix70: full merge (local same-character build wins, cloud fills
        // empty slots / cloud-only characters / cards union), not just
        // cloud-only characters.
        const before = charactersOf(save).length;
        saveToUpload = mergeSaves(save, cloud);
        preservedCharacters = Math.max(0, charactersOf(saveToUpload).length - before);
      }
    }
    const updatedAt = new Date().toISOString();
      const { error } = await client.from("saves")
        .upsert({ user_id: user.id, data: saveToUpload, updated_at: updatedAt });
      if (error) throw error;
      // fix70: read back and verify content, not just the timestamp. A
      // same-time old-content row must not be reported as uploaded.
      const uploadHash = hashSave(saveToUpload);
      const readback = await fetchCloud().catch(() => null);
      if (!readback || hashSave(readback.data) !== uploadHash) {
        setStatus("雲端上傳驗證失敗，將重試");
        return false;
      }
      writeMeta({ hash: uploadHash, cloudUpdatedAt: normalizeTime(readback.updated_at || updatedAt) }); syncDiag("upload", uploadHash, saveToUpload, uploadHash); if (importPending) { try { localStorage.removeItem("ro-cloud-import-pending"); } catch {} }
      lastRawHash = saveToUpload === save ? rawHash : null;
      setStatus("雲端已上傳 " + new Date().toLocaleTimeString() + (preservedCharacters ? "（已保留另一裝置 " + preservedCharacters + " 名角色，重新整理後可見）" : ""));
      return true;
    } catch (error) {
      console.error("Cloud upload", error);
      if (manual) setStatus("雲端上傳失敗");
      return false;
    } finally { busy = false; }
  }

  async function download() {
    if (!user || busy) return;
    busy = true;
    try {
      const cloud = await fetchCloud();
      if (!cloud) { setStatus("雲端還沒有存檔"); return; }
      // 單一來源匯入：不再以 confirm 阻擋還原
      backupLocal();
      applySave(cloud.data);
      writeMeta({ hash: hashSave(cloud.data), cloudUpdatedAt: normalizeTime(cloud.updated_at) });
      await progressStorage.flush(); location.reload();
    } catch (error) {
      console.error("Cloud download", error);
      setStatus("雲端下載失敗");
    } finally { busy = false; }
  }

  // reconcile 防重複：INITIAL_SESSION 與 getSession 會同時觸發，
  // 同一使用者在同一頁面只跑一次；並行呼叫共用同一個 promise。
  function reconcile() { if (inBattle() || inTown()) { setTimeout(reconcile, 30000); return Promise.resolve(); }
    if (!user) return Promise.resolve();
    if (reconcilePromise) return reconcilePromise;
    if (reconciledUserId === user.id) return Promise.resolve();
    const userId = user.id;
    reconcilePromise = (async () => {
      try {
        { const timer = setInterval(() => { if (inBattle() || inTown()) return; const chars = charactersOf(makeSave(readProgress())).length; if (chars > 0 && document.body.innerText.includes("0/15")) { const save = makeSave(readProgress()); normalizeCharacters(save); for (const [key, value] of readProgress()) { if (value == null) continue; const mirrored = key === charactersKey ? JSON.stringify(save.data[charactersKey] ?? []) : value; try { localStorage.setItem(savePrefix() + key, mirrored); localStorage.setItem(key, mirrored); } catch {} } if (!inBattle() && !inTown() && !sessionStorage.getItem("ro-charselect-reload-v6")) { sessionStorage.setItem("ro-charselect-reload-v6", "1"); clearInterval(timer); location.reload(); } } }, 2000); setTimeout(() => clearInterval(timer), 60000); } if (await reconcileOnce()) reconciledUserId = userId;
      } finally {
        reconcilePromise = null;
        // 通知全服發放/排行榜/交易模組可以動作了（只在真正跑完時發一次）
        window.dispatchEvent(new CustomEvent("ro-cloud-reconciled"));
      }
    })();
    return reconcilePromise;
  }

  async function reconcileOnce() {
    try {
      const localSave0 = makeSave(readProgress());
    if (normalizeCharacters(localSave0)) { applySave(localSave0); location.reload(); return true; }
    const cloud = await fetchCloud();
      // claimedGrants / claimedTrades 以聯集為準：刪掉本機領取記錄也領不到第二次（伺服器另有記錄）
      const cloudAccount = accountOf(cloud?.data);
      const claimedFields = ["claimedGrants", "claimedTrades", "claimedDaily"]
        .filter(field => Array.isArray(cloudAccount[field]) && cloudAccount[field].length);
      if (claimedFields.length) {
        const account = accountOf(makeSave(readProgress()));
        let changed = false;
        for (const field of claimedFields) {
          const merged = [...new Set([...(account[field] ?? []), ...cloudAccount[field]])];
          if (merged.length !== (account[field] ?? []).length) {
            account[field] = merged;
            changed = true;
          }
        }
        if (changed) {
          progressStorage.setItem(savePrefix() + "ro-survivors.account.v1", JSON.stringify(account));
        }
      }
      const entries = readProgress();
      const localSave = makeSave(entries);
      const localHash = hashSave(localSave);
      const meta = readMeta();
      if (!cloud) { await upload(true, null); return true; } if ((() => { try { return !!localStorage.getItem("ro-cloud-import-pending"); } catch { return false; } })()) { await upload(true, cloud); return true; }
      const cloudHash = hashSave(cloud.data);
      const cloudUpdatedAt = normalizeTime(cloud.updated_at);
      if (cloudHash === localHash) {
        writeMeta({ hash: localHash, cloudUpdatedAt });
        lastRawHash = hashEntries(entries);
        return true;
      }
      // GM 清存檔標記（account.gmClearedAt）：雲端被管理員清掉後，本機舊存檔
      // 不准寫回去，強制還原成雲端空存檔。meta 已對上這次清除（還原過了）就放行，
      // 之後的新進度正常上傳、標記自然被覆蓋掉。
      if (cloudAccount.gmClearedAt && !restoredAfter(cloudAccount.gmClearedAt) && normalizeTime(meta.cloudUpdatedAt) !== cloudUpdatedAt) {
        applySave(cloud.data);
        writeMeta({ hash: cloudHash, cloudUpdatedAt });
        sessionStorage.setItem(restoredMessageKey, "你的存檔已被管理員清除，已還原成空存檔。");
        await progressStorage.flush(); location.reload();
        return true;
      }
      // 一邊是空存檔時自動讓有資料的一邊勝出，不跳確認、不還原迴圈
      if (isEmptySave(localSave) && !isEmptySave(cloud.data)) {
        applySave(cloud.data);
        writeMeta({ hash: cloudHash, cloudUpdatedAt });
        await progressStorage.flush(); location.reload();
        return true;
      }
      if (isEmptySave(cloud.data) && !isEmptySave(localSave)) {
        await upload(true, cloud);
        return true;
      }
      const localChanged = meta.hash !== undefined && meta.hash !== localHash;
      const cloudChanged = meta.cloudUpdatedAt !== undefined
        && normalizeTime(meta.cloudUpdatedAt) !== cloudUpdatedAt;
      if (localChanged && !cloudChanged) { await upload(true, cloud); return true; }
      if (cloudChanged && !localChanged) {
        // fix70: meta can be stale (official mirror / GM writes), so a
        // wholesale cloud restore here could revert a town re-spec.
        // Merge with local same-character winning, then upload.
        if (!isEmptySave(localSave)) backupLocal();
        applySave(mergeSaves(localSave, cloud)); syncDiag("reconcile-merge", cloudHash);
        await progressStorage.flush();
        await upload(true, cloud);
        return true;
      }
      // 兩邊相對上次同步都沒變、卻彼此不同：上傳時合併保留另一裝置角色的結果
    // （本機 meta 記的是合併前 hash），直接套用雲端讓保留的角色在本機出現，不跳確認。
    if (!localChanged && !cloudChanged && meta.hash !== undefined && meta.cloudUpdatedAt !== undefined) { await upload(true, cloud); return true; } if (false) {
      if (!isEmptySave(localSave)) backupLocal();
      applySave(cloud.data);
      writeMeta({ hash: cloudHash, cloudUpdatedAt });
      await progressStorage.flush(); location.reload();
      return true;
    }
    // fix69: 兩邊都有變更（或第一次登入且兩邊不同）一律合併：
    // 本機配點/天賦保留，雲端獨有角色/卡片/背包補回，合併後上傳。
    // 不再跳確認、不再讓舊雲端整包覆蓋較新本機。
    if (!isEmptySave(localSave)) backupLocal();
    applySave(mergeSaves(localSave, cloud)); syncDiag("reconcile-both", cloudHash);
    await progressStorage.flush();
    await upload(true, cloud);
      return true;
    } catch (error) {
      console.error("Cloud reconcile", error);
      setStatus(`雲端同步失敗：${error?.message || error}`);
      return false; // 失敗允許下次登入事件重試
    }
  }

  // Email+密碼登入面板：不寄信，不受 email rate limit 影響；
  // Email 連結登入保留為備用小按鈕（忘記密碼/舊使用者可用，但有寄信額度限制）。
  const authErrorText = error => {
    const message = error?.message ?? "";
    if (/invalid login credentials/i.test(message)) return "Email 或密碼錯誤（新朋友請先按「註冊」）";
    if (/already registered|already exists/i.test(message)) return "這個 Email 已註冊，請直接登入";
    if (/password/i.test(message) && /least|weak|short/i.test(message)) return "密碼至少 6 碼";
    if (/email not confirmed/i.test(message)) return "Email 尚未確認，請去信箱點確認連結後再登入";
    if (/rate limit/i.test(message)) return "操作太頻繁，請稍後再試";
    if (/invalid email|unable to validate email/i.test(message)) return "Email 格式不正確";
    return `失敗：${message || "未知錯誤"}`;
  };
  let authPanel = null;
  function closeAuthPanel() { authPanel?.remove(); authPanel = null; }
  function openAuthPanel() {
    closeAuthPanel();
    authPanel = document.createElement("div");
    authPanel.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45)";
    const card = document.createElement("div");
    card.style.cssText = "background:#fff8ec;color:#3a2c1c;border:2px solid #c9a45c;border-radius:12px;padding:20px;width:min(320px,90vw);box-shadow:0 8px 32px rgba(0,0,0,.35);font-size:14px";
    const title = document.createElement("div");
    title.textContent = "☁️ 雲端登入";
    title.style.cssText = "font-size:17px;font-weight:bold;margin-bottom:12px";
    const emailInput = document.createElement("input");
    emailInput.type = "email";
    emailInput.placeholder = "Email";
    emailInput.autocomplete = "email";
    const passwordInput = document.createElement("input");
    passwordInput.type = "password";
    passwordInput.placeholder = "密碼（至少 6 碼）";
    passwordInput.autocomplete = "current-password";
    for (const input of [emailInput, passwordInput]) {
      input.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-bottom:10px;padding:9px 10px;border:1px solid #c9a45c;border-radius:8px;font-size:14px";
    }
    const message = document.createElement("div");
    message.style.cssText = "min-height:18px;margin-bottom:8px;color:#b03a2e";
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px";
    const signInButton = document.createElement("button");
    signInButton.className = "ro-btn small";
    signInButton.type = "button";
    signInButton.textContent = "登入";
    signInButton.style.flex = "1";
    const signUpButton = document.createElement("button");
    signUpButton.className = "ro-btn small";
    signUpButton.type = "button";
    signUpButton.textContent = "註冊新帳號";
    signUpButton.style.flex = "1";
    row.append(signInButton, signUpButton);
    const magicButton = document.createElement("button");
    magicButton.type = "button";
    magicButton.textContent = "忘記密碼？改用 Email 連結登入（寄信額度有限）";
    magicButton.style.cssText = "display:block;margin:12px auto 0;background:none;border:none;color:#8a6d3b;font-size:12px;text-decoration:underline;cursor:pointer";
    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.textContent = "取消";
    closeButton.style.cssText = "display:block;margin:8px auto 0;background:none;border:none;color:#888;font-size:12px;cursor:pointer";
    card.append(title, emailInput, passwordInput, message, row, magicButton, closeButton);
    authPanel.appendChild(card);
    document.body.appendChild(authPanel);
    emailInput.focus();

    const readCredentials = () => {
      const email = emailInput.value.trim();
      const password = passwordInput.value;
      if (!email) { message.textContent = "請輸入 Email"; return null; }
      if (password.length < 6) { message.textContent = "密碼至少 6 碼"; return null; }
      return { email, password };
    };
    const setBusy = busyState => {
      signInButton.disabled = signUpButton.disabled = magicButton.disabled = busyState;
    };
    signInButton.onclick = async () => {
      const credentials = readCredentials();
      if (!credentials) return;
      setBusy(true);
      message.textContent = "登入中…";
      const { error } = await client.auth.signInWithPassword(credentials);
      setBusy(false);
      if (error) { message.textContent = authErrorText(error); return; }
      closeAuthPanel();
      setStatus("雲端登入成功");
    };
    signUpButton.onclick = async () => {
      const credentials = readCredentials();
      if (!credentials) return;
      setBusy(true);
      message.textContent = "註冊中…";
      const { data, error } = await client.auth.signUp(credentials);
      setBusy(false);
      if (error) { message.textContent = authErrorText(error); return; }
      // 已註冊的 Email 註冊時 Supabase 會回傳空 identities 且不寄信
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        message.textContent = "這個 Email 已註冊，請直接登入";
        return;
      }
      if (data.session) {
        closeAuthPanel();
        setStatus("註冊成功，已登入雲端");
      } else {
        message.textContent = "註冊成功，請去信箱點確認連結後再登入";
      }
    };
    magicButton.onclick = async () => {
      const email = emailInput.value.trim();
      if (!email) { message.textContent = "請先輸入 Email"; return; }
      setBusy(true);
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: location.origin + location.pathname },
      });
      setBusy(false);
      message.textContent = error
        ? "登入信寄送失敗（寄信額度可能已用完，請改用密碼登入）"
        : "登入連結已寄出，請去信箱點連結";
      if (!error) setStatus("登入連結已寄出，請去信箱點連結");
    };
    closeButton.onclick = closeAuthPanel;
    authPanel.onclick = event => { if (event.target === authPanel) closeAuthPanel(); };
    passwordInput.onkeydown = event => { if (event.key === "Enter") signInButton.onclick(); };
  }
  loginButton.onclick = () => user ? openCloudPanel() : openAuthPanel();
  // Cloud login opens only the Supabase panel; GM also only trusts this login.
  const openStandaloneCloud = async () => {
    if (!user) {
      const { data } = await client.auth.getSession().catch(() => ({ data: {} }));
      if (data?.session?.user) user = data.session.user;
    }
    if (user) openCloudPanel(); else openAuthPanel();
  };
  window.__standaloneCloudOpen = openStandaloneCloud;
  document.addEventListener("click", (event) => {
    const target = event.target.closest?.("#sp-cloud, #save-cloud, #sp-login-tab, #sp-register-tab, #pb-register");
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    void openStandaloneCloud();
  }, true);
  if (window.__pendingStandaloneCloud) {
    window.__pendingStandaloneCloud = false;
    void openStandaloneCloud();
  }
  // 舊魔法連結使用者設定密碼，之後改用 Email+密碼登入，不再需要寄信
  setPasswordButton.onclick = async () => {
    const password = prompt("設定雲端登入密碼（至少 6 碼），之後用 Email+密碼登入：");
    if (!password) return;
    if (password.length < 6) { alert("密碼至少 6 碼"); return; }
    const again = prompt("再輸入一次密碼確認：");
    if (again !== password) { alert("兩次密碼不一致，未設定"); return; }
    const { error } = await client.auth.updateUser({ password });
    if (error) alert(`設定密碼失敗：${authErrorText(error)}`);
    else alert("密碼設定成功！之後在任何裝置用 Email+密碼就能登入雲端。");
  };
  uploadButton.onclick = () => upload(true);
  downloadButton.onclick = download;
  logoutButton.onclick = async () => { closeCloudPanel(); await client.auth.signOut(); };

  client.auth.onAuthStateChange((event, session) => {
    window.dispatchEvent(new CustomEvent("ro-cloud-auth-changed", { detail: { email: session?.user?.email ?? null } }));
    const nextUser = session?.user ?? null;
    const userChanged = (nextUser?.id ?? null) !== (user?.id ?? null);
    user = nextUser;
    render();
    if (!user) { reconciledUserId = null; lastRawHash = null; return; }
    // TOKEN_REFRESHED 等事件不重跑 reconcile；只有換使用者/新登入才跑
    if (userChanged || event === "SIGNED_IN") void reconcile();
  });
  const { data } = await client.auth.getSession();
  if (!user && data.session?.user) {
    user = data.session.user;
    render();
    void reconcile(); // 與 INITIAL_SESSION 同時觸發時由 reconcile 防重複擋下
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void upload(false);
  });
  setInterval(() => {
    if (document.visibilityState === "visible" && !reconcilePromise) void upload(false);
  }, 1_800_000);
}

init().catch(error => console.error("Cloud save init", error));

export { hashSave, stableStringify, isEmptySave, mergeCloudOnlyCharacters, mergeSaves };
// fix42: switch-character black screen watchdog + equipment merge (never delete/overwrite non-empty)
(function(){
  var seenUI=false,blackTicks=0,tries=0;
  function parse(v){try{return JSON.parse(v);}catch(e){return null;}}
  function eqCount(c){return c&&c.equipped&&typeof c.equipped==='object'?Object.values(c.equipped).filter(Boolean).length:0;}
  function invCount(c){return c&&Array.isArray(c.inventory)?c.inventory.length:0;}
  function itemKey(it){return it&&(it.uid||it.id||it.itemId||JSON.stringify(it));}
  function collect(node,chars,accounts,depth){
    if(!node||typeof node!=='object'||depth>6)return;
    if(Array.isArray(node)){node.forEach(function(x){collect(x,chars,accounts,depth+1);});return;}
    if(typeof node.name==='string'&&(node.equipped||node.inventory||node.look))chars.push(node);
    if(Array.isArray(node.inventory)&&(node.kafra!==undefined||node.dust!==undefined||node.materials||node.cards))accounts.push(node);
    Object.values(node).forEach(function(x){collect(x,chars,accounts,depth+1);});
  }
  function repair(){
    tries++;
    var charsKey='ro-survivors.characters.v1',acctKey='ro-survivors.account.v1';
    var curChars=parse(localStorage.getItem(charsKey));
    if(!Array.isArray(curChars)||!curChars.length)return false;
    var allChars=[],allAccts=[],summary=[];
    for(var i=0;i<localStorage.length;i++){
      var k=localStorage.key(i);if(!k||k.indexOf('ro-')!==0)continue;
      var v=parse(localStorage.getItem(k));if(!v)continue;
      var cs=[],as=[];collect(v,cs,as,0);
      if(k.indexOf('.run.v1')>=0&&(v.equipped||v.inventory))cs.push(Object.assign({name:'__run__'+k.split('.run.v1')[1]},v));
      cs.forEach(function(c){allChars.push(c);});as.forEach(function(a){allAccts.push(a);});
      if(cs.length||as.length)summary.push(k+':'+cs.map(function(c){return c.name+'/eq'+eqCount(c)+'/inv'+invCount(c);}).join(',')+(as.length?' acctInv'+Math.max.apply(null,as.map(invCount)):' '));
    }
    if(location.search.indexOf('diag')>=0){
      var d=document.getElementById('fix42-diag');
      if(!d){d=document.createElement('div');d.id='fix42-diag';d.style.cssText='display:none;position:fixed;left:0;bottom:0;z-index:2147483647;background:#001;color:#0f0;font:11px monospace;max-width:70vw;max-height:40vh;overflow:auto;white-space:pre-wrap';document.body.appendChild(d);}
      d.textContent='FIX42 '+summary.join('\n');
    }
    var changed=false;
    curChars.forEach(function(cur){
      if(!cur.look||typeof cur.look!=='object')cur.look={};
      cur.look.gender=String(cur.look.gender||cur.gender||'f').charAt(0);
      allChars.forEach(function(src){
        if(src===cur)return;
        var same=(src.name===cur.name)||(src.id&&cur.id&&src.id===cur.id)||src.name==='__run__:'+cur.id||src.name==='__run__.'+cur.id;
        if(!same)return;
        if(src.equipped&&typeof src.equipped==='object'){
          if(!cur.equipped||typeof cur.equipped!=='object')cur.equipped={};
          Object.keys(src.equipped).forEach(function(slot){if(src.equipped[slot]&&!cur.equipped[slot]){cur.equipped[slot]=src.equipped[slot];changed=true;}});
        }
        if(Array.isArray(src.inventory)&&src.inventory.length){
          if(!Array.isArray(cur.inventory))cur.inventory=[];
          var have={};cur.inventory.forEach(function(it){have[itemKey(it)]=1;});
          src.inventory.forEach(function(it){if(it&&!have[itemKey(it)]){cur.inventory.push(it);have[itemKey(it)]=1;changed=true;}});
        }
      });
    });
    var acct=parse(localStorage.getItem(acctKey));
    if(acct&&allAccts.length){
      if(!Array.isArray(acct.inventory))acct.inventory=[];
      var haveA={};acct.inventory.forEach(function(it){haveA[itemKey(it)]=1;});
      allAccts.forEach(function(src){src.inventory.forEach(function(it){if(it&&!haveA[itemKey(it)]){acct.inventory.push(it);haveA[itemKey(it)]=1;changed=true;}});});
      if(changed)localStorage.setItem(acctKey,JSON.stringify(acct));
    }
    if(changed){
      localStorage.setItem(charsKey,JSON.stringify(curChars));
      var hash=curChars.map(function(c){return c.name+eqCount(c)+'/'+invCount(c);}).join('|');
      if(!document.querySelector('#hud:not(.hidden),#lobby-ui:not(.hidden)')&&sessionStorage.getItem('fix42-reloaded')!==hash){sessionStorage.setItem('fix42-reloaded',hash);setTimeout(function(){location.reload();},600);}
    }
    return changed;
  }
  /* fix74 repair disabled: stale localStorage overwrote IDB plain */
  var repairTimer=setInterval(function(){return;try{repair();}catch(e){}if(tries>15)clearInterval(repairTimer);},2000);
  setInterval(function(){
    var hasCanvas=!!document.querySelector('canvas');
    var text=(document.body&&document.body.innerText)||'';
    var hasUI=hasCanvas||text.indexOf('正在進入')>=0||text.indexOf('普隆德拉')>=0||text.indexOf('載入')>=0||text.indexOf('開始遊戲')>=0||text.indexOf('切換角色')>=0||text.indexOf('選擇角色')>=0;
    if(hasUI){seenUI=true;blackTicks=0;return;}
    if(seenUI&&text.length<300){blackTicks++;if(blackTicks>=90){var last=+sessionStorage.getItem('fix42-black-reload')||0;if(Date.now()-last>20000){sessionStorage.setItem('fix42-black-reload',String(Date.now()));location.reload();}}}
  },1000);
})();
// fix43: main bundle reads slot-prefixed progressStorage (IndexedDB); cloud/GM write plain
// localStorage keys. Merge equipment both ways, write both, reload once if IDB was poorer.
(function(){
  var tries=0;
  function parse(v){try{return JSON.parse(v);}catch(e){return null;}}
  function score(list){if(!Array.isArray(list))return -1;return list.reduce(function(s,c){return s+((c&&c.equipped)?Object.values(c.equipped).filter(Boolean).length*100:0)+((c&&Array.isArray(c.inventory))?c.inventory.length:0);},0);}
  function sync(){return; // fix74 stale localStorage must not overwrite IDB plain
    tries++;
    var prefix='';try{prefix=savePrefix()||'';}catch(e){}
    var ck='ro-survivors.characters.v1',ak='ro-survivors.account.v1';
    var plain=parse(localStorage.getItem(ck));
    var idb=null;try{idb=parse(progressStorage.getItem(prefix+ck));}catch(e){}
    if(location.search.indexOf('diag')>=0){var d=document.getElementById('fix42-diag');if(d)d.textContent+='\nFIX43 prefix='+prefix+' plainScore='+score(plain)+' idbScore='+score(idb)+' plainChars='+(Array.isArray(plain)?plain.length:'-')+' idbChars='+(Array.isArray(idb)?idb.length:'-');}
    if(!Array.isArray(plain)||!plain.length)return;
    if(score(plain)>score(idb)){
      try{progressStorage.setItem(prefix+ck,JSON.stringify(plain));}catch(e){}
      var acct=localStorage.getItem(ak);if(acct){try{progressStorage.setItem(prefix+ak,acct);}catch(e){}}
      var hash=prefix+score(plain);
      if(!document.querySelector('#hud:not(.hidden),#lobby-ui:not(.hidden)')&&sessionStorage.getItem('fix43-reloaded')!==hash){sessionStorage.setItem('fix43-reloaded',hash);setTimeout(function(){location.reload();},800);}
    }else if(Array.isArray(idb)&&score(idb)>score(plain)){
      localStorage.setItem(ck,JSON.stringify(idb));
    }
  }
  try{sync();}catch(e){console.warn('fix43 sync',e);}
  var t=setInterval(function(){try{sync();}catch(e){}if(tries>10)clearInterval(t);},2000);
})();
// fix44: equipped uids resolve via profile/account inventory, which was empty (23B)
// while character/backup inventories held the items. Union all inventory items
// into profile.v1 + account.v1 (plain + progressStorage), never deleting.
(function(){
  var tries=0;
  function parse(v){try{return JSON.parse(v);}catch(e){return null;}}
  function keyOf(it){return it&&(it.uid||JSON.stringify(it));}
  function collectInv(node,out,depth){
    if(!node||typeof node!=='object'||depth>7)return;
    if(Array.isArray(node)){node.forEach(function(x){collectInv(x,out,depth+1);});return;}
    if(Array.isArray(node.inventory))node.inventory.forEach(function(it){if(it&&typeof it==='object')out.push(it);});
    Object.values(node).forEach(function(x){collectInv(x,out,depth+1);});
  }
  function sync(){return; // fix74 stale account overwrite disabled
    tries++;
    var items=[];
    for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(!k||k.indexOf('ro-')!==0)continue;collectInv(parse(localStorage.getItem(k)),items,0);}
    var prefix='';try{prefix=savePrefix()||'';}catch(e){}
    ['ro-survivors.profile.v1','ro-survivors.account.v1'].forEach(function(k){
      var cur=parse(localStorage.getItem(k));
      var idb=null;try{idb=parse(progressStorage.getItem(prefix+k));}catch(e){}
      var base=(cur&&typeof cur==='object')?cur:((idb&&typeof idb==='object')?idb:{});if(idb&&Array.isArray(idb.inventory))items=items.concat(idb.inventory);
      if(!Array.isArray(base.inventory))base.inventory=[];
      var have={},before=base.inventory.length;
      base.inventory.forEach(function(it){have[keyOf(it)]=1;});
      items.forEach(function(it){var kk=keyOf(it);if(kk&&!have[kk]){base.inventory.push(it);have[kk]=1;}});
      var changed=base.inventory.length!==before;
      if(location.search.indexOf('diag')>=0){var d=document.getElementById('fix42-diag');if(d&&tries===1)d.textContent+='\nFIX44 '+k+' inv='+base.inventory.length+' pool='+items.length;}
      if(changed){
        localStorage.setItem(k,JSON.stringify(base));
        try{progressStorage.setItem(prefix+k,JSON.stringify(base));}catch(e){}
        var hash=k+base.inventory.length;
        var done44=(sessionStorage.getItem('fix44-reloaded')||'').split('|');if(!document.querySelector('#hud:not(.hidden),#lobby-ui:not(.hidden)')&&done44.indexOf(hash)<0){done44.push(hash);sessionStorage.setItem('fix44-reloaded',done44.join('|'));setTimeout(function(){location.reload();},800);}
      }
    });
  }
  try{sync();}catch(e){console.warn('fix44 sync',e);}
  var t=setInterval(function(){try{sync();}catch(e){}if(tries>10)clearInterval(t);},2000);
})();
// fix45 diag: shapes of account/profile/character/equipped/inventory item
(function(){if(location.search.indexOf('diag')<0)return;function p(v){try{return JSON.parse(v);}catch(e){return null;}}
function show(){var d=document.getElementById('fix42-diag');if(!d)return;
['ro-survivors.account.v1','ro-survivors.profile.v1'].forEach(function(k){var v=p(localStorage.getItem(k));d.textContent+='\nFIX45 '+k+' keys='+(v?Object.keys(v).join(','):'null')+' inv0='+JSON.stringify(v&&v.inventory&&v.inventory[0]).slice(0,220);});
var chars=p(localStorage.getItem('ro-survivors.characters.v1'))||[];
chars.forEach(function(c){d.textContent+='\nFIX45 char '+c.name+' keys='+Object.keys(c).join(',')+' eq='+JSON.stringify(c.equipped||null).slice(0,220)+' inv0='+JSON.stringify((c.inventory&&c.inventory[0])||null).slice(0,220);});
var bk=p(localStorage.getItem('ro-survivors.gm-backup.latest'));
d.textContent+='\nFIX45 backup keys='+(bk?Object.keys(bk).join(','):'null');
if(bk)Object.keys(bk).forEach(function(k){var v=bk[k];if(v&&typeof v==='object')d.textContent+='\nFIX45 backup.'+k+' '+(Array.isArray(v)?'arr'+v.length:Object.keys(v).join(','));});
}
setTimeout(show,2500);})();
// fix46: black screen keeps a cleared canvas, so judge by UI text only.
(function(){var seen=false,ticks=0;setInterval(function(){
  var text=(document.body&&document.body.innerText)||'';
  var hasUI=text.indexOf('正在進入')>=0||text.indexOf('普隆德拉')>=0||text.indexOf('載入')>=0||text.indexOf('開始遊戲')>=0||text.indexOf('切換角色')>=0||text.indexOf('選擇角色')>=0||text.indexOf('角色 C')>=0;
  if(hasUI){seen=true;ticks=0;return;}
  if(seen&&text.length<300&&!document.querySelector('#hud:not(.hidden),#lobby-ui:not(.hidden)')){ticks++;if(ticks>=90){var last=+sessionStorage.getItem('fix46-black')||0;if(Date.now()-last>15000){sessionStorage.setItem('fix46-black',String(Date.now()));location.reload();}}}
},1000);})();
// fix47: account.v1 plain was null; rebuild from richest account-like object
// (backup/cloud shapes) + union inventory, write plain+IDB repeatedly.
(function(){var tries=0;function p(v){try{return JSON.parse(v);}catch(e){return null;}}
function keyOf(it){return it&&(it.uid||JSON.stringify(it));}
function collect(node,accts,items,depth){if(!node||typeof node!=='object'||depth>7)return;
 if(Array.isArray(node)){node.forEach(function(x){collect(x,accts,items,depth+1);});return;}
 if(Array.isArray(node.inventory)){node.inventory.forEach(function(it){if(it&&typeof it==='object')items.push(it);});
  if(node.kafra!==undefined||node.dust!==undefined||node.materials||node.cards||node.zeny!==undefined)accts.push(node);}
 Object.values(node).forEach(function(x){collect(x,accts,items,depth+1);});}
function sync(){return; // fix74 stale account overwrite disabled
tries++;if(document.querySelector('#hud:not(.hidden),#lobby-ui:not(.hidden)'))return;var accts=[],items=[];
 for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(!k||k.indexOf('ro-')!==0)continue;collect(p(localStorage.getItem(k)),accts,items,0);}
 accts.sort(function(a,b){return Object.keys(b).length-Object.keys(a).length;});
 var base=accts[0]?JSON.parse(JSON.stringify(accts[0])):{};
 if(!Array.isArray(base.inventory))base.inventory=[];
 var have={};base.inventory.forEach(function(it){have[keyOf(it)]=1;});
 items.forEach(function(it){var kk=keyOf(it);if(kk&&!have[kk]){base.inventory.push(it);have[kk]=1;}});
 var prefix='';try{prefix=savePrefix()||'';}catch(e){}
 var cur=p(localStorage.getItem('ro-survivors.account.v1'));
 var curInv=cur&&Array.isArray(cur.inventory)?cur.inventory.length:0;
 if(location.search.indexOf('diag')>=0&&tries===1){var d=document.getElementById('fix42-diag');if(d)d.textContent+='\nFIX47 acctKeys='+Object.keys(base).join(',')+' inv='+base.inventory.length+' curInv='+curInv;}
 if(base.inventory.length>curInv||!cur){localStorage.setItem('ro-survivors.account.v1',JSON.stringify(base));
  try{progressStorage.setItem(prefix+'ro-survivors.account.v1',JSON.stringify(base));}catch(e){}
  var hash='acct'+base.inventory.length;
  if(!document.querySelector('#hud:not(.hidden),#lobby-ui:not(.hidden)')&&sessionStorage.getItem('fix47-reloaded')!==hash){sessionStorage.setItem('fix47-reloaded',hash);setTimeout(function(){location.reload();},800);}}}
try{sync();}catch(e){console.warn('fix47',e);}
var t=setInterval(function(){try{sync();}catch(e){}if(tries>10)clearInterval(t);},2000);})();

// fix66: restore full-map vacuum during the 15s victory loot countdown (lootUntil/closeAt), upstream 2.9 merge.
(function(){setInterval(function(){try{var w=(window.__roTest&&window.__roTest.getWorld&&window.__roTest.getWorld())||(window.expedition&&window.expedition.world&&window.expedition.world());if(w&&w.closeAt>w.time){if(typeof w.vacuum==='function')w.vacuum();if(w.player)['pickups','gems','orbs','drops','loot','items','expGems','souls'].forEach(function(k){if(Array.isArray(w[k]))w[k].forEach(function(p){if(p){p.x=w.player.x;p.y=w.player.y;if('vx' in p)p.vx=0;if('vy' in p)p.vy=0}})});if(typeof w.updatePickups==='function')w.updatePickups(0.5);if(typeof w.sweepPickups==='function')w.sweepPickups();}}catch(e){}},250);})();
(function(){var found=null;setInterval(function(){try{if(!found||typeof found.vacuum!=='function'){for(var k in window){try{var v=window[k];if(v&&typeof v==='object'&&typeof v.vacuum==='function'&&'lootUntil' in v&&'closeAt' in v){found=v;break;}if(v&&typeof v==='object'&&typeof v.world==='function'){var w=v.world();if(w&&typeof w.vacuum==='function'&&'lootUntil' in w){found=w;break;}}}catch(e){}}}if(found&&found.lootUntil>found.time&&found.closeAt>found.time)found.vacuum();}catch(e){}},500);})();

// fix97: main-menu watchdog v3. fix97 clicked the guest tab before
// sp-play, but cloud-save treats an explicit guest-tab choice while
// signed in as switchToGuest(): it sets the persisted guest flag and
// clears the cloud user, so entry ran as guest with a blank roster and
// South Gate stayed disabled. NEVER click the guest tab here. Instead:
//  - login/register panel up: click its enabled "playGame" action button
//    (cloud-save startFromAccount path, keeps the cloud identity);
//  - guest panel already up: click sp-play directly;
//  - also drop any guest flag fix97 persisted and reload once so the
//    saved cloud session is checked again;
//  - charselect up but roster blank while storage holds characters:
//    mirror characters to the plain localStorage key the bundle scans,
//    dispatch ro-local-save-imported, re-enter via splash if no slots
//    were ever rendered, reload once as last resort;
//  - roster rendered but nothing selected (South Gate disabled): click
//    the first non-empty slot so the bundle re-renders with a selection.
(function () {
  try {
    var clearedGuest = false;
    for (var i = sessionStorage.length - 1; i >= 0; i--) {
      var k = sessionStorage.key(i);
      if (k && /cloud-auth.*:guest$/.test(k) && sessionStorage.getItem(k) === "1") {
        sessionStorage.removeItem(k); clearedGuest = true;
      }
    }
    if (clearedGuest && !sessionStorage.getItem("fix97-guest-restore")) {
      sessionStorage.setItem("fix97-guest-restore", "1");
      setTimeout(function () { location.reload(); }, 300);
      return;
    }
  } catch (e) {}
  var stuck = 0, entries = 0, lastSlotClick = 0, seenGame = false, startedAt = Date.now();
  var vis = function (id) { var e = document.getElementById(id); return !!e && !e.hidden && !e.classList.contains("hidden") && e.getClientRects().length > 0; };
  var storageChars = function () {
    try { return charactersOf(makeSave(readProgress())); } catch (e) { return []; }
  };
  var mirrorChars = function (chars) {
    try {
      var cur = JSON.parse(localStorage.getItem(charactersKey) || "null");
      if (!Array.isArray(cur) || cur.length < chars.length) localStorage.setItem(charactersKey, JSON.stringify(chars));
    } catch (e) {}
  };
  var enter = function () {
    var play = document.getElementById("sp-play");
    if (!play || play.disabled || !play.classList.contains("ready") || entries >= 3) return false;
    // Account panel up: its primary action runs startFromAccount, which
    // switches panels internally without dropping the cloud identity.
    var panels = ["sp-login-panel", "sp-register-panel"];
    for (var i = 0; i < panels.length; i++) {
      var panel = document.getElementById(panels[i]);
      if (panel && !panel.hidden) {
        var btns = panel.querySelectorAll("button");
        for (var j = 0; j < btns.length; j++) {
          if (!btns[j].disabled && /開始遊玩|Jugar|Start playing|Jogar|ゲーム開始/.test(btns[j].textContent || "")) {
            entries++; btns[j].click(); return true;
          }
        }
        return false; // signed-in panel without an enabled entry: wait
      }
    }
    var guestPanel = document.getElementById("sp-guest-panel");
    if (guestPanel && !guestPanel.hidden) { entries++; play.click(); return true; }
    return false;
  };
  var watchdogTimer = setInterval(function () {
    try {
      // fix99: once the player has been in town/battle, never touch the
      // splash again. A laggy transition hiding both for a few seconds
      // used to resurrect the start page mid-play.
      if (vis("lobby-ui") || vis("hud")) { seenGame = true; stuck = 0; clearInterval(watchdogTimer); return; }
      if (seenGame || Date.now() - startedAt > 180000) { clearInterval(watchdogTimer); return; }
      var splash = document.getElementById("splash");
      var play = document.getElementById("sp-play");
      var playReady = !!play && !play.disabled && play.classList.contains("ready");
      if (vis("charselect")) {
        var slots = document.querySelectorAll("#slots .slot");
        var filled = document.querySelectorAll("#slots .slot:not(.empty)");
        if (filled.length) {
          stuck = 0;
          var town = document.getElementById("btn-town");
          var selected = document.querySelector("#slots .slot.selected:not(.empty)");
          if (town && town.disabled && !selected && Date.now() - lastSlotClick > 5000) {
            lastSlotClick = Date.now();
            filled[0].click();
          }
          return;
        }
        var chars = storageChars();
        if (!chars.length) { stuck = 0; return; }
        stuck++;
        if (stuck === 2) {
          mirrorChars(chars);
          window.dispatchEvent(new Event("ro-local-save-imported"));
        } else if (stuck === 5 && !slots.length) {
          // Roster render never ran: go back through the splash entry.
          document.getElementById("charselect").classList.add("hidden");
          if (splash) splash.classList.remove("hidden", "menu", "leaving");
          if (!enter()) stuck = 4;
        } else if (stuck >= 9 && !sessionStorage.getItem("fix97-menu-reload")) {
          sessionStorage.setItem("fix97-menu-reload", "1");
          mirrorChars(chars);
          location.reload();
        }
        return;
      }
      // Charselect hidden and not in town/battle.
      var splashGone = !splash || splash.classList.contains("hidden") ||
        splash.classList.contains("leaving") || splash.classList.contains("menu") || !vis("splash");
      if (splashGone) {
        stuck++;
        if (stuck >= 3) {
          if (splash) splash.classList.remove("hidden", "menu", "leaving");
          if (playReady) enter();
          stuck = 0;
        }
        return;
      }
      var identity = document.getElementById("sp-cloud-identity") ||
        document.getElementById("standalone-cloud-identity");
      var loggedIn = !!identity && /@|已登入/.test(identity.textContent || "");
      var accountPanel = ["sp-login-panel", "sp-register-panel"].some(function (id) {
        var p = document.getElementById(id); return !!p && !p.hidden;
      });
      if (playReady && (loggedIn || accountPanel)) {
        stuck++;
        if (stuck >= 5) { enter(); stuck = 0; }
      } else stuck = 0;
    } catch (e) {}
  }, 1000);
})();
