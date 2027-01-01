// GM 面板（發放型）：改 Local Storage 存檔（account.v1 / characters.v1），
// 套用前自動備份")||x.textContent.includes("套用（即時生效）")||x.textContent.includes("套用（即時生效）本機存檔 JSON，套用後 reload；雲端存檔會自動同步上雲。
// 密碼保護只是避免朋友誤開，不是真正的安全機制（存檔本來就在本機）。
const GM_PASSWORD = "gm520"; // 之後要改密碼改這裡
const GM_ADMIN_EMAIL = "pwing5230@gmail.com"; // 只有這個 email 雲端登入才能開面板
// 共用單例 client（見 standalone-supabase.js）：以前每次檢查都新建一個
// GoTrue client 且不釋放，timer/listener 累積、auth lock 互相等待。
async function gmSupabaseClient() {
  const { getSupabaseClient } = await import("./standalone-supabase.js?v=20261224supa2");
  return getSupabaseClient();
}
let cachedAdminEmail = null; let lastAdminCheckAt = 0; const GM_RESUME_KEY = "ro-survivors.gm-resume.v1"; function markGmResume() { try { sessionStorage.setItem(GM_RESUME_KEY, String(Date.now())); } catch {} } function resumeGmPanelAfterReload() { let at = 0; try { at = Number(sessionStorage.getItem(GM_RESUME_KEY) || 0); if (at) sessionStorage.removeItem(GM_RESUME_KEY); } catch {} if (!at || Date.now() - at > 120000) return; const started = Date.now(); const timer = setInterval(() => { const gmBtn = [...document.querySelectorAll("button")].find((b) => b.textContent.trim().startsWith("GM")); if (gmBtn) { clearInterval(timer); gmBtn.click(); return; } const startBtn = [...document.querySelectorAll("button")].find((b) => b.textContent.includes("開始遊戲")); if (startBtn) startBtn.click(); if (Date.now() - started > 20000) clearInterval(timer); }, 500); }
async function isGmAdmin() {
  if (cachedAdminEmail === GM_ADMIN_EMAIL) return true; if (Date.now() - lastAdminCheckAt < 3000) return false; lastAdminCheckAt = Date.now();
  try {
    const client = await gmSupabaseClient();
    if (!client) return false;
    const { data: { session } } = await client.auth.getSession();
    cachedAdminEmail = session?.user?.email?.trim().toLowerCase() ?? "";
    return cachedAdminEmail === GM_ADMIN_EMAIL;
  } catch { return false; }
}
import { progressStorage } from "./save-storage.js?v=20261224cloud17";import { saveKey } from "./save-slots.js?v=20261224cloud17";
const accountKey = "ro-survivors.account.v1";
const charactersKey = "ro-survivors.characters.v1";
const progressKeys = new Set([
  charactersKey, accountKey,
  "ro-survivors.pets.v1", "ro-survivors.achievements.v1", "ro-survivors.cosmetics.v1",
]);
const characterKey = /^ro-survivors\.(?:run|stages-seen)\.v1\.[\w-]{1,40}$/;
const baseProgressKey = key => key.includes(":") ? key.slice(key.lastIndexOf(":") + 1) : key; const isProgressKey = key => progressKeys.has(baseProgressKey(key)) || characterKey.test(baseProgressKey(key)); const slotProgressKey = key => key.includes(":") ? key : saveKey(key);

// 素材（礦石）id，來自 bundle 的精煉礦石表；後三個是其他素材 id（名稱未知，顯示 id）
let MATERIALS = [
  [1010, "1010 Phracon（精煉 +1~+4）"],
  [1011, "1011 Emveretarcon（精煉 +5~+7）"],
  [984, "984 神之金屬 Oridecon（武器 +8~+10）"],
  [985, "985 鋁 Elunium（防具 +8~+10）"],
  [7620, "7620 濃縮神之金屬（鐵匠已不用）"],
  [7619, "7619 濃縮鋁（鐵匠已不用）"],
  [22682, "22682 活動企劃書"],
  [6481, "6481 神聖岩石碎片"],
  [11723, "11723 影子精煉武器金屬"], [9148, "9148 🥚 Evil Snake Lord 寵物蛋（蛇王）"], [9149, "9149 🥚 蟻后寵物蛋"], [9150, "9150 🥚 卡崙寶寶寵物蛋"],
];
// 已知卡片 id（standalone-content.js 的商店卡片）；其他卡片可用自訂 id 發
let CARDS = [[4003, "4003 波利卡片"], [4007, "4007 綠棉蟲卡片"], [4085, "4085 皮里恩卡片"], [4143, "4143 塔奧群卡卡片"], [4144, "4144 卡崙卡片"]];


const GEAR_NAMES={5038:"小惡魔帽",2299:"獸人頭盔",2256:"山羊頭盔",5013:"兔耳髮圈",2234:"后冠",2311:"毛皮大衣",2353:"奧丁的祝福",2367:"剪裁服裝",2515:"迪塔樂披肩",2507:"棉質襯衫",2418:"迪塔樂長靴",2419:"暗影戰靴",2115:"巴基力亞鋼盾",2614:"智慧項鍊",2678:"耳環",2679:"黑玫瑰",1124:"短劍",1131:"小劍",1138:"鋼鐵之劍",1466:"長槍",1722:"弓",1734:"弩",1504:"斧",1519:"戰斧",1528:"雙刃斧",1222:"古代匕首",1250:"拳刃",1253:"卡塔勒拳刃",1261:"拳刃[2]",1265:"拳刃[3]",1304:"戰斧[4]",1370:"雙刃斧[4]",13301:"手槍",13303:"左輪手槍",13001:"步槍",13156:"獵槍",13160:"散彈槍",1252:"短劍[2]",1254:"短劍[3]",1256:"短劍[4]",1262:"拳刃[4]",1803:"拳套",1805:"拳套[2]",1809:"拳套[3]",1812:"拳套[4]",1813:"拳套[5]",1550:"斧[2]",1553:"斧[3]",1555:"火靈之書",1557:"預言錄",1558:"日記本",1901:"小提琴",1905:"魯特琴",1909:"豎琴",1913:"電子吉他",1950:"鞭子",1954:"鋼鐵鞭子",1958:"幸運鞭子",1964:"秘鞭 眷戀",1217:"雙刃短劍",13006:"黑龍鱗",2322:"絲質外袍",2527:"龍的呼吸"};
const GEAR_SLOT_LABELS={head_top:"頭上",head_mid:"頭中",head_low:"頭下",weapon:"武器",shield:"盾牌",armor:"盔甲",garment:"披肩",shoes:"鞋子",acc:"飾品"}; let gearCatalog=new Map(); const gearName=id=>{const entry=gearCatalog.get(Number(id));const name=GEAR_NAMES[id]??entry?.name;const slot=entry?.slot?`【${GEAR_SLOT_LABELS[entry.slot]??entry.slot}】`:"";return name?`${id} ${slot}${name}`:`${id} ${slot}未命名裝備（名稱待查）`;}; /* GM 裝備清單必須是遊戲全部裝備（含頭上/頭中/頭下與各副本掉落），不能只用 standalone-content 的商店子集（只有 63 件且沒有頭中/頭下）；完整目錄在 soul_linker chunk（scripts/equipment-catalog.mjs 同樣讀該 chunk 的裝備表），依實際載入資源找，不寫死 hash。 */ async function loadFullGearCatalog(){try{const resources=performance.getEntriesByType?.("resource")?.map(entry=>entry.name)??[];let chunkUrls=[...new Set(resources.filter(url=>/\/build\/soul_linker-[^/]+\.js(?:\?|$)/.test(url)))];if(!chunkUrls.length){const mainUrl=resources.find(url=>/\/build\/main-[^/]+\.js(?:\?|$)/.test(url))??document.querySelector('script[src*="build/main-"]')?.src;if(mainUrl){const mainText=await (await fetch(mainUrl)).text();const match=mainText.match(/soul_linker-[A-Za-z0-9_-]+\.js/);if(match)chunkUrls=[new URL(match[0],mainUrl).href];}}const mods=[];for(const url of chunkUrls){try{mods.push(await import(url));}catch{}}try{mods.push(await import("./standalone-guild-war-catalog.js"));}catch{}const exported=mods.flatMap(mod=>Object.values(mod));let items=null;for(const value of exported){if(!value||typeof value!=="object"||Array.isArray(value))continue;const gearLike=Object.entries(value).filter(([key,item])=>/^\d+$/.test(key)&&item&&typeof item==="object"&&typeof item.slot==="string"&&GEAR_SLOT_LABELS[item.slot]);if(!items||gearLike.length>items.length)items=gearLike;}if(!items||items.length<100)return[];const badName=s=>typeof s!=="string"||!s.trim()||s.trim().length<2||/^[0-9.]+(p\d+)?%?$/.test(s.trim())||/\.\d+\.p\d+$/.test(s.trim())||/^\d+%$/.test(s.trim());let nameFn=null,bestScore=0;for(const value of []){if(typeof value!=="function")continue;try{const a=value(5038),b=value(4003),c=value(1010);if(!badName(a)&&!badName(b)&&!badName(c)&&a!==b){let score=0;if(a.includes("小惡魔"))score+=3;if(b.includes("波利"))score+=3;if(/Phracon|精煉/.test(c))score+=3;if(/[\u4e00-\u9fff]/.test(a)&&/[\u4e00-\u9fff]/.test(b))score+=2;if(score>bestScore){bestScore=score;nameFn=value;}}}catch{}}if(bestScore<5)nameFn=null;const nameDicts=exported.filter(value=>value&&typeof value==="object"&&!badName(value[5038])&&!badName(value[4003])&&/[\u4e00-\u9fff]/.test(String(value[5038])+String(value[4003])));const nameMap=new Map();for(const url of chunkUrls){try{const text=await (await fetch(url)).text();for(const m of text.matchAll(/(?:^|[,{\s])(\d{3,5}):"([^"]{2,40})"/g)){const nid=Number(m[1]);if(/[\u4e00-\u9fff]/.test(m[2])&&!nameMap.has(nid))nameMap.set(nid,m[2]);}}catch{}}const resolveName=(id,item)=>{let name=nameMap.get(id);if(nameFn){try{const resolved=nameFn(id);if(!badName(resolved))name=resolved.trim();}catch{}}if(!name)for(const dict of nameDicts){if(!badName(dict[id])){name=String(dict[id]).trim();break;}}if(!name&&item&&!badName(item.name))name=item.name.trim();return name;};gearCatalog=new Map(items.map(([key,item])=>[Number(key),{slot:item.slot,name:resolveName(Number(key),item)}]));const knownMat=new Map(MATERIALS),knownCard=new Map(CARDS),matMap=new Map(),cardMap=new Map();const isCardId=id=>(id>=4000&&id<5000)||(id>=95101&&id<95200);for(const value of exported){if(!value||typeof value!=="object"||Array.isArray(value))continue;const entries=Object.entries(value).filter(([key,item])=>/^\d+$/.test(key)&&item&&typeof item==="object");const cardEntries=entries.filter(([key])=>isCardId(Number(key)));if(cardEntries.length>=20)for(const [key,item] of cardEntries){const id=Number(key);if(!cardMap.has(id))cardMap.set(id,item);}for(const [key,item] of entries){const id=Number(key);if(isCardId(id)||(item.slot&&GEAR_SLOT_LABELS[item.slot]))continue;const tag=String(item.type??item.kind??item.category??"");if((/material|consum|misc|egg|potion|etc/i.test(tag)||(id>=9000&&id<9200))&&!matMap.has(id))matMap.set(id,item);}}const mats=[...matMap.entries()].map(([id,item])=>[id,knownMat.get(id)??(id+" "+(resolveName(id,item)??"未命名素材"))]);const cardsList=[...cardMap.entries()].map(([id,item])=>[id,knownCard.get(id)??(id+" 【卡片】"+(resolveName(id,item)??"未命名卡片"))]);for(const [id,name] of MATERIALS)if(!mats.some(([m])=>m===id))mats.push([id,name]);for(const [id,name] of CARDS)if(!cardsList.some(([m])=>m===id))cardsList.push([id,name]);mats.sort((a,b)=>a[0]-b[0]);cardsList.sort((a,b)=>a[0]-b[0]);if(mats.length>MATERIALS.length)MATERIALS=mats;if(cardsList.length>CARDS.length)CARDS=cardsList;const slotOrder=Object.keys(GEAR_SLOT_LABELS);return[...gearCatalog.keys()].sort((a,b)=>slotOrder.indexOf(gearCatalog.get(a).slot)-slotOrder.indexOf(gearCatalog.get(b).slot)||a-b);}catch{return[];}}
const readJSON = (key, fallback) => {
  try { return JSON.parse((isProgressKey(key) ? progressStorage : localStorage).getItem(isProgressKey(key) ? slotProgressKey(key) : key)) ?? fallback; } catch { return fallback; }
};

// GM 專屬稱號：遊戲本身沒有稱號/頭銜系統（achievements 只有點數、cosmetics 只有外觀），
// 稱號存 account.gmTitle（會隨雲端存檔同步），由本模組在角色選擇畫面與南門大廳顯示徽章。
let lastAccountRaw = null;
let lastTitle = "";
const gmTitle = () => {
  const raw = progressStorage.getItem(slotProgressKey(accountKey));
  if (raw === lastAccountRaw) return lastTitle; // 存檔沒變不重複 parse
  lastAccountRaw = raw;
  let title = "";
  try { title = JSON.parse(raw ?? "{}")?.gmTitle ?? ""; } catch {}
  lastTitle = typeof title === "string" && title.trim() ? title.trim().slice(0, 24) : "";
  return lastTitle;
};
function ensureTitleBadge() {
  const title = gmTitle();
  for (const [containerId, badgeId] of [["profile-bar", "gm-title-badge"], ["lobby-town", "gm-title-badge-town"]]) {
    const container = document.getElementById(containerId);
    if (!container) continue;
    let badge = document.getElementById(badgeId);
    if (!title) { badge?.remove(); continue; }
    if (!badge) {
      badge = el("span", null,
        "display:inline-block;background:linear-gradient(180deg,#ffe27a,#b8860b);color:#3a2a00;" +
        "font-weight:bold;border-radius:999px;padding:1px 10px;margin:2px 4px;font-size:13px;" +
        "box-shadow:0 0 8px rgba(255,210,80,.8)");
      badge.id = badgeId;
      const anchor = containerId === "profile-bar" ? document.getElementById("pb-name") : null;
      if (anchor?.parentNode) anchor.after(badge); else container.prepend(badge);
    }
    const text = `【${title}】`;
    if (badge.textContent !== text) badge.textContent = text;
  }
}
let badgeTimer = 0;
function watchTitleBadge() {
  ensureTitleBadge();
  // 只觀察徽章所在的兩個容器，不要 observe 整個 body subtree：
  // 遊戲畫面 DOM 一直變動時，全域 observer callback 會被頻繁觸發。
  const containers = ["profile-bar", "lobby-town"]
    .map(id => document.getElementById(id)).filter(Boolean);
  const targets = containers.length ? containers : [document.body];
  const observer = new MutationObserver(() => {
    if (badgeTimer) return; // 節流：500ms 內只排一次
    badgeTimer = setTimeout(() => { badgeTimer = 0; ensureTitleBadge(); }, 500);
  });
  for (const target of targets) {
    observer.observe(target, { childList: true, subtree: true });
  }
}

function backupLocal() {
  const data = {};
  for (const key of progressStorage.keys()) {
    if (isProgressKey(key) && key.startsWith(saveKey(""))) data[key] = readJSON(key, null);
  }
  data[charactersKey] ??= [];
  const save = { format: "ro-survivors-save", version: 1, exportedAt: new Date().toISOString(), data };

  
  
  
  try { localStorage.setItem("ro-survivors.gm-backup.latest", JSON.stringify(save)); } catch {}
}

const el = (tag, text, style) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (style) node.style.cssText = style;
  return node;
};
const numInput = (value, width = 90) => {
  const input = el("input", null, `width:${width}px`);
  input.type = "number";
  input.value = value;
  input.min = "-9999";
  return input;
};
const amount = input => {
  const value = Math.floor(Number(input.value));
  return Number.isSafeInteger(value) && value !== 0 ? value : 0;
};

async function init() {
  watchTitleBadge(); resumeGmPanelAfterReload();
  const actions = document.getElementById("save-transfer-actions");
  if (!actions) return;
  let gearIds = [];
  gearIds = await loadFullGearCatalog();  if (!gearIds.length) { try { gearIds = (await import("./standalone-content.js")).STANDALONE_GEAR_IDS ?? []; } catch {} }

  const gmButton = el("button", "GM");
  gmButton.className = "ro-btn small";
  gmButton.type = "button";
  gmButton.hidden = true; // 朋友看不到也開不了；管理員 email 登入才顯示
  actions?.append(gmButton);
  const floatBtn=el("button","👑 GM"); floatBtn.id="gm-float-btn"; floatBtn.type="button"; floatBtn.title="GM選單（F9）"; floatBtn.style.cssText="position:fixed;right:14px;bottom:86px;z-index:99998;padding:10px 14px;border-radius:999px;border:2px solid #ffd76a;background:linear-gradient(180deg,#5b3a8a,#2c1a4d);color:#ffe9a8;font-weight:800;box-shadow:0 4px 16px rgba(0,0,0,.5);cursor:pointer"; floatBtn.hidden=true; if(!document.getElementById("gm-float-btn"))document.body.append(floatBtn);
  const syncFloat=async()=>{floatBtn.hidden=!(await isGmAdmin());}; void syncFloat(); setInterval(syncFloat,5000); window.addEventListener("ro-cloud-auth-changed", () => { void syncFloat(); void refreshGmVisibility(); });
  floatBtn.onclick=()=>gmButton.click();
  addEventListener("keydown",e=>{if(e.key==="F9"){e.preventDefault(); if(!floatBtn.hidden) gmButton.click();}});
  const refreshGmVisibility = async () => { gmButton.hidden = !(await isGmAdmin()); };
  void refreshGmVisibility();
  try {
    const client = await gmSupabaseClient();
    client?.auth.onAuthStateChange((_event, session) => {
      cachedAdminEmail = session?.user?.email?.trim().toLowerCase() ?? "";
      gmButton.hidden = cachedAdminEmail !== GM_ADMIN_EMAIL;
    });
  } catch {}

  gmButton.onclick = async () => {
    if (!(await isGmAdmin())) { alert("GM 面板只有管理員能開（請用管理員 email 雲端登入）"); return; }
    if (false) { // 管理員 email 已驗證，免密碼直接開
      const password = prompt("GM 密碼：");
      if (password !== GM_PASSWORD) { if (password !== null) alert("密碼錯誤"); return; }
      sessionStorage.setItem("ro-gm-unlocked", "1");
    }
    openPanel(gearIds);
  };
}

function openPanel(gearIds) {
  document.getElementById("gm-panel")?.remove();
  // 工作副本：所有發放先改這裡，按「套用」才備份+寫入+reload
  const account = readJSON(accountKey, {});
  account.kafra ??= 0;
  account.dust ??= 0;
  account.materials ??= {};
  account.cards ??= {};
  account.jewels ??= {};
  account.inventory ??= [];
  account.unlocks ??= [];
  const characters = readJSON(charactersKey, []);
  const pending = [];

  const overlay = el("div", null,
    "position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:99999;display:flex;" +
    "align-items:center;justify-content:center");
  overlay.id = "gm-panel";
  const box = el("div", null,
    "background:#1c1f2b;color:#eee;max-width:560px;width:92%;max-height:88vh;overflow:auto;" +
    "border-radius:12px;padding:16px;font-size:14px;line-height:1.9");
  overlay.append(box);
  const title = el("div", "GM 管理器", "font-size:18px;font-weight:bold");
  const status = el("div", `目前 Kafra ${account.kafra} · Dust ${account.dust} · 角色 ${characters.length} 個`, "opacity:.8");
  const pendingBox = el("div", "尚未套用任何變更", "white-space:pre-wrap;color:#ffd479"); pendingBox.id = "gmPendingBox";
  box.append(title, status);

  const section = name => {
    const wrap = el("div", null, "border-top:1px solid #444;margin-top:10px;padding-top:8px");
    wrap.append(el("b", name));
    box.append(wrap);
    return wrap;
  };
  const row = (parent, ...nodes) => {
    const line = el("div", null, "display:flex;gap:6px;align-items:center;flex-wrap:wrap");
    line.append(...nodes);
    parent.append(line);
    return line;
  };
  const stage = text => {
    pending.push(text);
    pendingBox.textContent = "待套用：\n" + pending.map(item => "· " + item).join("\n");
  };
  const addToMap = (map, id, qty) => { map[id] = (map[id] ?? 0) + qty; };
  const actionButton = (text, fn) => {
    const button = el("button", text);
    button.type = "button";
    button.onclick = fn;
    return button;
  };

  // 貨幣
  const currency = section("貨幣");
  const kafraQty = numInput(10000);
  const dustQty = numInput(1000);
  row(currency, el("span", "Kafra 點數 +"), kafraQty, actionButton("加入", () => {
    const qty = amount(kafraQty); if (!qty) return;
    account.kafra += qty; stage(`Kafra +${qty}（→ ${account.kafra}）`);
  }));
  row(currency, el("span", "Dust +"), dustQty, actionButton("加入", () => {
    const qty = amount(dustQty); if (!qty) return;
    account.dust += qty; stage(`Dust +${qty}（→ ${account.dust}）`);
  }));

  // 素材
  const materials = section("素材（礦石）");
  const materialSelect = el("select");
  for (const [id, name] of MATERIALS) {
    const option = el("option", `${name}（目前 ${account.materials[id] ?? 0}）`);
    option.value = id;
    materialSelect.append(option);
  }
  const materialQty = numInput(99);
  const materialCustom = numInput("", 90);
  materialCustom.placeholder = "自訂編號（名稱待查）";
  row(materials, materialSelect, el("span", "×"), materialQty, actionButton("發放", () => {
    const qty = amount(materialQty); if (!qty) return;
    const id = materialSelect.value;
    addToMap(account.materials, id, qty);
    stage(`${MATERIALS.find(([mid]) => String(mid) === String(id))?.[1] ?? `${id} 未命名素材`} +${qty}（→ ${account.materials[id]}）`);
  }));
  row(materials, el("span", "自訂素材 id"), materialCustom, actionButton("發放自訂", () => {
    const qty = amount(materialQty); const id = amount(materialCustom);
    if (!qty || !id) return;
    addToMap(account.materials, id, qty);
    stage(`${MATERIALS.find(([mid]) => String(mid) === String(id))?.[1] ?? `${id} 未命名素材`} +${qty}（→ ${account.materials[id]}）`);
  }));
  row(materials, actionButton("一鍵：全部素材 +999、Kafra +100000", () => {
    for (const [id] of MATERIALS) addToMap(account.materials, id, 999);
    account.kafra += 100000;
    stage("全部素材 +999、Kafra +100000");
  }));

  // 卡片
  const cards = section("卡片");
  const cardSelect = el("select");
  for (const [id, name] of CARDS) {
    const option = el("option", `${name}（目前 ${account.cards[id] ?? 0}）`);
    option.value = id;
    cardSelect.append(option);
  }
  const cardQty = numInput(1);
  const cardCustom = numInput("", 90);
  cardCustom.placeholder = "自訂編號（名稱待查）";
  row(cards, cardSelect, el("span", "×"), cardQty, actionButton("發放", () => {
    const qty = amount(cardQty); if (!qty) return;
    const id = cardSelect.value;
    addToMap(account.cards, id, qty);
    stage(`${CARDS.find(([cid]) => String(cid) === String(id))?.[1] ?? `${id} 未命名卡片`} +${qty}（→ ${account.cards[id]}）`);
  }));
  row(cards, el("span", "自訂卡片 id"), cardCustom, actionButton("發放自訂", () => {
    const qty = amount(cardQty); const id = amount(cardCustom);
    if (!qty || !id) return;
    addToMap(account.cards, id, qty);
    stage(`${CARDS.find(([cid]) => String(cid) === String(id))?.[1] ?? `${id} 未命名卡片`} +${qty}（→ ${account.cards[id]}）`);
  }));

  // 裝備 / 道具
  const gear = section("裝備（進帳號倉庫）");
  const gearSelect = el("select");
  for (const id of gearIds) {
    const option = el("option", gearName(id));
    option.value = id;
    gearSelect.append(option);
  }
  const gearCustom = numInput("", 90);
  gearCustom.placeholder = "自訂編號（名稱待查）";
  const gearQty = numInput(1, 60); /* 圖示選道具把數量寫進本區第一個數字欄，必須是數量欄而非品質欄 gm15 */  const gearQuality = numInput(4, 60);
  const gearTier = numInput(2, 60);
  const rollGmAffixes = (quality, tier, mode) => { const q = Math.min(5, Math.max(0, quality)); const t = Math.min(4, Math.max(1, tier)); if (mode === "strAgiMax") return gmFix79Affixes(q, t); if (mode && mode.startsWith("skill:")) return gmFix79Affixes(q, t, mode.slice(6)); const pool = ["str", "agi", "vit", "int", "dex", "luk"].sort(() => Math.random() - 0.5); const out = []; const primary = () => ({ stat: pool.pop(), value: (4 + Math.floor(Math.random() * 5)) * t }); if (q >= 1) out.push(primary()); if (q >= 3) out.push(primary()); if (q >= 2) out.push({ stat: "crit", value: (1 + Math.floor(Math.random() * 4)) * t }); if (q >= 3) out.push({ stat: "flee", value: (2 + Math.floor(Math.random() * 4)) * t }); if (q >= 4) out.push({ stat: "skill", skill: "basic", value: ((3 + Math.floor(Math.random() * 5)) * t) / 100 }); return out; };
  const giveGear = id => {
    if (!id) return;
    const q = Math.max(0, Math.min(5, Math.floor(Number(gearQuality.value)) || 0)); const t = Math.max(1, Math.min(4, Math.floor(Number(gearTier.value)) || 1)); const n = Math.max(1, Math.min(50, amount(gearQty) || 1)); for (let i = 0; i < n; i++) account.inventory.push({
      uid: `gm-${Date.now()}-${Math.floor(Math.random() * 1e9)}`,
      itemId: id,
      quality: q,
      tier: t,
      affixes: rollGmAffixes(q, t, gearAffixMode.value),
      cards: [],
      isNew: true,
    });
    stage(`${gearName(id)} ×${n}（quality ${q} / tier ${t}，副詞條 ${(q >= 1) + (q >= 2) + (q >= 3) + (q >= 4)} 條）`);
  };
  const gearAffixMode = el("select"); for (const [v, label] of [["random", "詞綴隨機"], ["strAgiMax", "詞綴 STR+AGI 最高"], ["skill:finger_offensive","第五格 彈指神通最強"], ["skill:arrow_vulcan","第五格 奧義箭亂舞最強"], ["skill:dissonance","第五格 不諧和音最強"], ["skill:triple_action","第五格 三連攻擊最強"], ["skill:rapid_shower","第五格 五連擊最強"], ["skill:back_stab","第五格 背刺最強"], ["skill:raid","第五格 潛擊最強"]]) { const o = el("option", label); o.value = v; gearAffixMode.append(o); }
  row(gear, gearSelect, el("span", "×"), gearQty, el("span", "quality"), gearQuality, el("span", "tier"), gearTier, gearAffixMode,
    actionButton("發放", () => giveGear(Number(gearSelect.value))));
  row(gear, el("span", "自訂裝備 id"), gearCustom,
    actionButton("發放自訂", () => giveGear(amount(gearCustom))));

  // 寶石（jewels，字串 id，例如 g.str.4）
  const jewels = section("寶石 Jewels");
  const jewelId = el("input", null, "width:110px");
  jewelId.placeholder = "例如 g.str.4";
  const jewelQty = numInput(1);
  row(jewels, jewelId, el("span", "×"), jewelQty, actionButton("發放", () => {
    const qty = amount(jewelQty); const id = jewelId.value.trim();
    if (!qty || !id) return;
    addToMap(account.jewels, id, qty);
    stage(`寶石 ${id} +${qty}（→ ${account.jewels[id]}）`);
  }));

  // 角色等級
  const chars = section("角色等級");
  if (!characters.length) {
    row(chars, el("span", "還沒有角色，先創角再來改等級"));
  } else {
    const charSelect = el("select");
    characters.forEach((character, index) => {
      const option = el("option",
        `${character.name}（${character.job} Lv${character.level ?? 1} / Job Lv${character.jobLevel ?? 1}）`);
      option.value = index;
      charSelect.append(option);
    });
    const levelInput = numInput(characters[0].level ?? 1, 70);
    const jobLevelInput = numInput(characters[0].jobLevel ?? 1, 70); const expInput = numInput(characters[0].exp ?? 0, 90); const jobExpInput = numInput(characters[0].jobExp ?? 0, 90);
    // 切換角色時同步欄位，避免把前一隻的等級/經驗套用到新選的角色
    charSelect.addEventListener("change", () => {
      const character = characters[Number(charSelect.value)];
      if (!character) return;
      levelInput.value = character.level ?? 1;
      jobLevelInput.value = character.jobLevel ?? 1;
      expInput.value = character.exp ?? 0;
      jobExpInput.value = character.jobExp ?? 0;
    });
    row(chars, charSelect);
    row(chars, el("span", "基本等級"), levelInput, el("span", "職業等級"), jobLevelInput, el("span", "基本經驗"), expInput, el("span", "職業經驗"), jobExpInput,
      actionButton("設定", () => {
        const character = characters[Number(charSelect.value)];
        const level = amount(levelInput);
        const jobLevel = amount(jobLevelInput);
        if (!character || !level || !jobLevel) return;
        character.level = level;
        character.jobLevel = jobLevel;
        character.exp = amount(expInput);
        character.jobExp = amount(jobExpInput);
        const option = charSelect.options[charSelect.selectedIndex];
        if (option) option.textContent = character.name + "（" + character.job + " Lv" + level + " / Job Lv" + jobLevel + "）";
        stage(`${character.name} 等級 → Lv${level} / Job Lv${jobLevel}（經驗 ${character.exp} / 職業經驗 ${character.jobExp}）`);
      }));
  }

  // GM 專屬稱號（顯示在角色選擇畫面與南門大廳；存 account.gmTitle，雲端存檔會同步）
  const titleSection = section("GM 專屬稱號");
  const titleInput = el("input", null, "width:160px");
  titleInput.value = account.gmTitle || "GM達令";
  titleInput.maxLength = 24; row(titleSection, el("span", account.gmTitle ? `目前稱號：【${account.gmTitle}】` : "目前還沒有稱號：按「設定稱號」後，再按上方綠色列「套用修改」即時生效"));
  row(titleSection, el("span", "稱號"), titleInput, actionButton("設定稱號", () => {
    const title = titleInput.value.trim().slice(0, 24);
    if (!title) return;
    account.gmTitle = title;
    stage(`稱號 → 【${title}】`);
  }), actionButton("清除稱號", () => {
    delete account.gmTitle;
    stage("清除稱號");
  }));

  // 全服發放：寫入 Supabase grants 表，朋友雲端登入後自動領一次（standalone-grants.js）。
  // 只有管理員 email（RLS 限制）能發布，所以要先用該 email 雲端登入；GM 密碼只是開面板。
  const grantsSection = section("全服發放（朋友雲端登入自動領一次）");
  const grantTitle = el("input", null, "width:180px");
  grantTitle.value = "GM達令全服發放";
  grantTitle.maxLength = 60;
  const grantKafra = numInput(0);
  const grantDust = numInput(0);
  const grantMaterialSelect = el("select");
  for (const [id, name] of MATERIALS) {
    const option = el("option", name);
    option.value = id;
    grantMaterialSelect.append(option);
  }
  const grantMaterialQty = numInput(0);
  const grantCardSelect = el("select");
  for (const [id, name] of CARDS) {
    const option = el("option", name);
    option.value = id;
    grantCardSelect.append(option);
  }
  const grantCardQty = numInput(0);
  const grantGearSelect = el("select");
  for (const id of gearIds) { const o = el("option", gearName(id)); o.value = id; grantGearSelect.append(o); }
  const grantGearQty = numInput(0);
  const grantGearQuality = numInput(4, 60);
  const grantGearTier = numInput(2, 60);
  const grantTitleText = el("input", null, "width:160px");
  grantTitleText.placeholder = "全服稱號（可空）";
  grantTitleText.maxLength = 24;
  const grantStatus = el("div", "", "white-space:pre-wrap;opacity:.85");
  const grantClient = gmSupabaseClient;
  const refreshGrants = async () => {
    try {
      const client = await grantClient();
      const { data: { session } } = await client.auth.getSession();
      const { data, error } = await client.from("grants")
        .select("title, payload, active, created_at")
        .order("created_at", { ascending: false }).limit(5);
      if (error) throw error;
      grantStatus.textContent =
        `雲端登入：${session?.user?.email ?? "未登入（發布需管理員 email 登入）"}\n` +
        (data?.length
          ? data.map(g => `· ${g.active ? "進行中" : "已停用"} ${g.title} ${JSON.stringify(g.payload)}`).join("\n")
          : "尚無全服發放");
    } catch (error) {
      grantStatus.textContent = `讀取發放失敗（grants 表建好了嗎？）${error.message ?? ""}`;
    }
  };
  row(grantsSection, el("span", "標題"), grantTitle);
  row(grantsSection, el("span", "Kafra"), grantKafra, el("span", "Dust"), grantDust);
  row(grantsSection, grantMaterialSelect, el("span", "×"), grantMaterialQty);
  row(grantsSection, grantCardSelect, el("span", "×"), grantCardQty);
  row(grantsSection, grantGearSelect, el("span", "×"), grantGearQty,
    el("span", "quality"), grantGearQuality, el("span", "tier"), grantGearTier);
  row(grantsSection, el("span", "稱號"), grantTitleText);
  row(grantsSection, actionButton("發布全服發放", async () => {
    const payload = {};
    if (amount(grantKafra)) payload.kafra = amount(grantKafra);
    if (amount(grantDust)) payload.dust = amount(grantDust);
    if (amount(grantMaterialQty)) payload.materials = { [grantMaterialSelect.value]: amount(grantMaterialQty) };
    if (amount(grantCardQty)) payload.cards = { [grantCardSelect.value]: amount(grantCardQty) };
    if (amount(grantGearQty) && grantGearSelect.value) payload.gear = [{
      itemId: Number(grantGearSelect.value), qty: amount(grantGearQty),
      quality: Math.max(0, Math.min(5, Math.floor(Number(grantGearQuality.value)) || 0)),
      tier: Math.max(1, Math.min(4, Math.floor(Number(grantGearTier.value)) || 1)),
    }];
    if (grantTitleText.value.trim()) payload.title = grantTitleText.value.trim().slice(0, 24);
    if (!Object.keys(payload).length) { alert("先填至少一項數量"); return; }
    if (!confirm(`發布全服發放「${grantTitle.value}」${JSON.stringify(payload)}？\n朋友雲端登入後每人領一次。`)) return;
    try {
      const client = await grantClient();
      const { error } = await client.from("grants")
        .insert({ title: grantTitle.value.trim() || "全服發放", payload });
      if (error) throw error;
      alert("全服發放已發布！朋友雲端登入後會自動收到。");
      void refreshGrants();
    } catch (error) {
      alert(`發布失敗：${error.message ?? error}\n（要用管理員 email 雲端登入，且 grants 表要先建好）`);
    }
  }), actionButton("停用最新一筆發放", async () => {
    try {
      const client = await grantClient();
      const { data, error } = await client.from("grants")
        .select("id, title").eq("active", true)
        .order("created_at", { ascending: false }).limit(1);
      if (error) throw error;
      if (!data?.length) { alert("沒有進行中的發放"); return; }
      if (!confirm(`停用「${data[0].title}」？還沒領的人就領不到了。`)) return;
      const { error: updateError } = await client.from("grants")
        .update({ active: false }).eq("id", data[0].id);
      if (updateError) throw updateError;
      void refreshGrants();
    } catch (error) {
      alert(`停用失敗：${error.message ?? error}`);
    }
  }));
  grantsSection.append(grantStatus);
  void refreshGrants();

  // 玩家管理：列出全部雲端玩家，可清存檔/刪除雲端存檔。
  // 資料來源 admin_list_players() RPC（email 在 auth.users，前端讀不到，見 docs/admin-players.sql）；
  // RPC 還沒建時退回直接讀 saves + leaderboard（看不到 email）。
  // 清存檔寫入 account.gmClearedAt 標記：玩家下次登入或自動上傳時，
  // standalone-cloud-save.js 認標記強制還原成空存檔，本機舊存檔寫不回來。
  // 「刪除雲端存檔」只是刪雲端那列，玩家本機存檔下次登入會重新上傳，要徹底清請用清存檔。
  const playersSection = section("玩家管理（雲端玩家）");
  const playersStatus = el("div", "", "white-space:pre-wrap;opacity:.85");
  const playersList = el("div");
  const emptySaveData = () => {
    const now = new Date().toISOString();
    return {
      format: "ro-survivors-save", version: 1, exportedAt: now,
      data: {
        [charactersKey]: [],
        [accountKey]: {
          kafra: 0, dust: 0, materials: {}, cards: {}, jewels: {},
          inventory: [], unlocks: [], gmClearedAt: now,
        },
      },
    };
  };
  const playerSummary = player => {
    const save = player.save_data;
    const account = save?.data?.[accountKey] ?? {};
    const characters = Array.isArray(save?.data?.[charactersKey]) ? save.data[charactersKey] : [];
    const main = characters.reduce((best, c) =>
      !best || (c.level ?? 1) > (best.level ?? 1) ? c : best, null);
    return {
      email: player.email || `（未知 email）${String(player.user_id).slice(0, 8)}…`,
      name: main?.name ?? player.lb_name ?? "（無角色）",
      job: main?.job ?? player.lb_job ?? "",
      level: main?.level ?? player.lb_level ?? null,
      jobLevel: main?.jobLevel ?? player.lb_job_level ?? null,
      kafra: account.kafra ?? 0,
      characterCount: characters.length,
      cleared: Boolean(account.gmClearedAt),
      updatedAt: player.save_updated_at ?? player.lb_updated_at ?? null,
    };
  };
  const refreshPlayers = async () => {
    playersStatus.textContent = "載入玩家列表中…";
    playersList.replaceChildren();
    try {
      const client = await gmSupabaseClient();
      if (!client) throw new Error("雲端未設定");
      let players = null;
      const rpc = await client.rpc("admin_list_players");
      if (!rpc.error) {
        players = rpc.data ?? [];
      } else {
        // RPC 未建（docs/admin-players.sql 還沒執行）：退回讀 saves + leaderboard 合併
        const [saves, board] = await Promise.all([
          client.from("saves").select("user_id, data, updated_at"),
          client.from("leaderboard").select("*"),
        ]);
        if (saves.error) throw saves.error;
        const byId = new Map();
        for (const row of saves.data ?? []) {
          byId.set(row.user_id, { user_id: row.user_id, save_data: row.data, save_updated_at: row.updated_at });
        }
        for (const row of board.data ?? []) {
          const entry = byId.get(row.user_id) ?? { user_id: row.user_id };
          Object.assign(entry, {
            lb_name: row.name, lb_job: row.job, lb_title: row.title,
            lb_level: row.level, lb_job_level: row.job_level,
            lb_power: row.power, lb_updated_at: row.updated_at,
          });
          byId.set(row.user_id, entry);
        }
        players = [...byId.values()];
        playersStatus.textContent = "（看不到 email：請先在 Supabase 執行 docs/admin-players.sql）\n";
      }
      if (!players.length) { playersStatus.textContent += "尚無雲端玩家"; return; }
      playersStatus.textContent += `共 ${players.length} 位玩家`;
      for (const player of players) {
        const info = playerSummary(player);
        const card = el("div", null,
          "border:1px solid #444;border-radius:8px;padding:8px 10px;margin-top:8px;line-height:1.6");
        const head = el("div", `${info.name}${info.job ? `（${info.job}）` : ""}` +
          (info.level !== null ? ` Lv${info.level} / Job Lv${info.jobLevel ?? 1}` : ""),
          "font-weight:bold");
        const detail = el("div",
          `${info.email}\n角色 ${info.characterCount} 個 · Kafra ${info.kafra}` +
          (info.cleared ? " · 已清存檔" : "") +
          `\n存檔更新：${info.updatedAt ? new Date(info.updatedAt).toLocaleString() : "無雲端存檔"}`,
          "white-space:pre-wrap;opacity:.85");
        const isSelf = player.email?.toLowerCase() === GM_ADMIN_EMAIL;
        const clearButton = actionButton("清存檔", async () => {
          const label = `${info.name}（${info.email}）`;
          if (!confirm(`確定要清掉 ${label} 的存檔？角色、貨幣、素材、卡片、裝備全部歸零，不能復原。`)) return;
          if (!confirm(`再確認一次：真的清掉 ${label} 的存檔？玩家下次登入會被還原成空存檔。`)) return;
          try {
            const client = await gmSupabaseClient();
            const { error } = await client.from("saves")
              .upsert({ user_id: player.user_id, data: emptySaveData(), updated_at: new Date().toISOString() });
            if (error) throw error;
            await client.from("leaderboard").delete().eq("user_id", player.user_id);
            alert(`已清掉 ${label} 的存檔。`);
            void refreshPlayers();
          } catch (error) {
            alert(`清存檔失敗：${error.message ?? error}\n（docs/admin-players.sql 執行了嗎？）`);
          }
        });
        clearButton.style.cssText = "background:#8a2b2b;color:#fff;padding:4px 10px";
        const deleteButton = actionButton("刪除雲端存檔", async () => {
          const label = `${info.name}（${info.email}）`;
          if (!confirm(`確定要刪除 ${label} 的雲端存檔？\n注意：他本機存檔還在，下次登入會重新上傳；要徹底清請用「清存檔」。`)) return;
          if (!confirm(`再確認一次：真的刪除 ${label} 的雲端存檔？`)) return;
          try {
            const client = await gmSupabaseClient();
            const { error } = await client.from("saves").delete().eq("user_id", player.user_id);
            if (error) throw error;
            await client.from("leaderboard").delete().eq("user_id", player.user_id);
            alert(`已刪除 ${label} 的雲端存檔。`);
            void refreshPlayers();
          } catch (error) {
            alert(`刪除失敗：${error.message ?? error}\n（docs/admin-players.sql 執行了嗎？）`);
          }
        });
        deleteButton.style.cssText = "background:#555;color:#fff;padding:4px 10px";
        card.append(head, detail);
        row(card, clearButton, deleteButton,
          isSelf ? el("span", "（這是達令自己）", "color:#ffd479") : el("span", ""));
        playersList.append(card);
      }
    } catch (error) {
      playersStatus.textContent =
        `載入玩家列表失敗：${error.message ?? error}\n（請先在 Supabase SQL Editor 執行 docs/admin-players.sql）`;
    }
  };
  row(playersSection, actionButton("重新整理玩家列表", () => void refreshPlayers()));
  playersSection.append(playersStatus, playersList);
  void refreshPlayers();

  // 套用 / 關閉
  const footer = section("套用");
  footer.append(pendingBox);
  const applyButton = actionButton("套用（即時生效）", async () => {
    if (!pending.length) { alert("還沒有任何變更"); return; }
    /*直接套用，不跳確認框*/
    try { backupLocal(); } catch {}
    progressStorage.setItem(slotProgressKey(accountKey), JSON.stringify(account));
    progressStorage.setItem(slotProgressKey(charactersKey), JSON.stringify(characters)); await Promise.race([progressStorage.flush?.() ?? Promise.resolve(), new Promise(resolve => setTimeout(resolve, 3000))]).catch(() => {}); window.dispatchEvent(new StorageEvent("storage", { key: slotProgressKey(charactersKey), newValue: JSON.stringify(characters) })); window.dispatchEvent(new StorageEvent("storage", { key: slotProgressKey(accountKey), newValue: JSON.stringify(account) }));
    const done=pending.splice(0); refreshPending(); pendingBox.textContent=`✅ 已即時套用 ${done.length} 項：${done.join("；")}（留在選單，可繼續加）`; window.dispatchEvent(new CustomEvent("ro-survivors:gm-applied",{detail:{items:done}})); window.dispatchEvent(new Event("ro-local-save-replaced")); window.dispatchEvent(new StorageEvent("storage",{key:accountKey,newValue:progressStorage.getItem(slotProgressKey(accountKey))}));
  });
  applyButton.style.cssText = "background:#b8860b;color:#fff;font-weight:bold;padding:6px 14px";
  row(footer, applyButton, actionButton("關閉（不套用）", () => overlay.remove()));
  overlay.onclick = event => { if (event.target === overlay) overlay.remove(); };
  document.body.append(overlay);
}

init().catch(error => console.error("GM panel init", error));
// 轉蛋/扭蛋發放 + 面板搜尋（追加注入，不改既有分區與套用流程；面板僅管理員可開）：
// 薑餅城雪夜祭：12355 聖誕節禮物、22685 冰暴騎士的禮物、7036 卡崙之牙、7219 許願襪與三種碎片（account.materials 道具）。
const GACHA_BALLS = [[25761, "25761 🎊 節慶扭蛋球"], [25764, "25764 🐍 白素貞扭蛋球"], [25759, "25759 🐍 蛇王扭蛋球"], [12355, "12355 🎁 聖誕節禮物（薑餅城扭蛋球）"], [22685, "22685 🎁 冰暴騎士的禮物（扭蛋球）"], [7036, "7036 🎁 卡崙之牙（扭蛋球）"], [7219, "7219 🧦 許願襪"], [6098, "6098 ❄️ 雪的結晶（聖誕節禮物碎片）"], [12812, "12812 ❄️ 冰霜碎片（冰暴騎士碎片）"], [6256, "6256 ❄️ 碎冰塊（卡崙之牙碎片）"]];
function gachaSelect() {
  const select = el("select");
  for (const [id, name] of GACHA_BALLS) {
    const option = el("option", name);
    option.value = id;
    select.append(option);
  }
  return select;
}
function gmExtraRow(...nodes) {
  const line = el("div", null, "display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px");
  line.append(...nodes);
  return line;
}
function gmExtraButton(text, fn) {
  const button = el("button", text);
  button.type = "button";
  button.onclick = fn;
  return button;
}
function gmEnhance(box){
 if(!box||!box.dataset||box.dataset.gmEnhanced)return; box.dataset.gmEnhanced="1";
 const st=el("style"); st.textContent=".gm-tabs{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.gm-tab{padding:7px 12px;border-radius:999px;border:1px solid #8a6d2f;background:#241a3d;color:#ffe9a8;cursor:pointer;font-weight:700}.gm-tab.on{background:linear-gradient(180deg,#ffd76a,#c9962e);color:#2c1a00}.gm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:8px;margin:8px 0}.gm-tile{display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 5px;border-radius:12px;border:1px solid #5b4a8a;background:linear-gradient(180deg,#2e2150,#1a1230);color:#fff;cursor:pointer;text-align:center}.gm-tile:hover{border-color:#ffd76a}.gm-tile.sel{outline:2px solid #7dff8a}.gm-tile img{width:36px;height:36px;image-rendering:pixelated}.gm-tile b{font-size:12px;line-height:1.25}.gm-tile span{font-size:11px;color:#ffd76a}.gm-picker{border:2px solid #8a6d2f;border-radius:16px;padding:12px;margin:10px 0;background:radial-gradient(circle at top,#3a2a63,#17102a)}"; document.head.append(st);
 const secs=[...box.querySelectorAll(":scope > div")].filter(d=>d.id==="gmXmasGacha"||d.firstElementChild?.tagName==="B"||d.firstElementChild?.tagName==="H3"||d.querySelector(":scope > h3"));
 const catOf=s=>{const t=(s.querySelector("h3,b")?.textContent||s.firstElementChild?.textContent||""); if(/聖誕|薑餅/.test(t))return"🎄聖誕專區"; if(/全服/.test(t))return"🌍全服發放"; if(/玩家|指定|管理/.test(t))return"👥玩家管理"; if(/稱號/.test(t))return"🏷️稱號"; if(/貨幣|等級|金幣|經驗|角色/.test(t))return"💰貨幣等級"; if(/轉蛋|扭蛋/.test(t))return"🎰扭蛋"; if(/素材|卡片|裝備|寶石|道具/.test(t))return"🎒道具"; return"✨其他";};
 secs.forEach(s=>s.dataset.gmCat=catOf(s));
 const tabs=el("div"); tabs.className="gm-tabs";
 const picker=el("div"); picker.className="gm-picker";
 picker.innerHTML="<b style='font-size:16px'>🖼️ 圖示選道具（點格子加入待套用，可連續點多件）</b>";
 const prow=el("div"); prow.style.cssText="display:flex;gap:8px;margin:8px 0;flex-wrap:wrap";
 const pq=el("input"); pq.type="search"; pq.placeholder="🔍 搜尋名稱 / ID / 蛇王"; pq.style.cssText="flex:1;min-width:180px;padding:9px;border-radius:10px";
 const qty=el("input"); qty.type="number"; qty.value="1"; qty.min="-9999"; qty.title="數量"; qty.style.cssText="width:84px;padding:9px;border-radius:10px";
 const toast=el("div","點格子後到上方綠色列按「套用（即時生效）」"); toast.style.cssText="color:#b7ffb7;font-weight:700";
 prow.append(pq,qty); const grid=el("div"); grid.className="gm-grid"; picker.append(prow,grid,toast);
 const seen=new Set(), items=[];
 secs.forEach(s=>{const cat=s.dataset.gmCat; s.querySelectorAll("select").forEach(sel=>{[...sel.options].forEach(o=>{const id=o.value; if(!/^\d+$/.test(id))return; const key=cat+":"+id; if(seen.has(key))return; seen.add(key); items.push({id,label:o.textContent.trim(),cat,sel,sec:s});});});});
 let curCat="🎒道具";
 const render=()=>{const xm=box.querySelector("#gmXmasGacha"); if(xm)xm.style.display=(curCat==="全部"||curCat==="🎄聖誕專區")?"":"none"; grid.innerHTML=""; const q=pq.value.trim().toLowerCase(); const list=items.filter(it=>(curCat==="全部"||it.cat===curCat||(curCat==="🎄聖誕專區"&&["25764","25761","12355","22685","7036","7219","6098","12812","6256"].includes(it.id)))&&(!q||it.label.toLowerCase().includes(q)||it.id.includes(q)||(q==="蛇王"&&it.id==="25764"))); if(!list.length){grid.textContent="查無道具，換個關鍵字試試";return;} list.slice(0,240).forEach(it=>{const b=el("button"); b.type="button"; b.className="gm-tile"; b.title=it.label; const img=el("img"); img.src=`https://static.divine-pride.net/images/items/item/${it.id}.png`; img.alt=it.label; img.loading="lazy"; img.onerror=()=>{img.replaceWith(el("span","🎁"));}; const nm=it.label.replace(/^\d+\s*/,""); b.append(img,el("b",nm),el("span",`ID ${it.id}`)); b.onclick=()=>{it.sel.value=it.id; it.sel.dispatchEvent(new Event("change",{bubbles:true})); const nums=[...it.sec.querySelectorAll("input[type=number]")]; if(nums[0])nums[0].value=qty.value||"1"; const btn=[...it.sec.querySelectorAll("button")].find(x=>/發放|發給自己|新增|加入/.test(x.textContent)); box.querySelectorAll(".gm-tile.sel").forEach(x=>x.classList.remove("sel")); b.classList.add("sel"); if(btn){btn.click(); toast.textContent=`✅ 已加入：${it.label} ×${qty.value||1}（可繼續點，最後按上方綠色列套用）`;}else toast.textContent=`已選取 ${it.label}，請在下方分區按發放`;}; grid.append(b);});};
 const cats=["全部",...new Set(secs.map(s=>s.dataset.gmCat))]; if(!cats.includes("🎄聖誕專區"))cats.push("🎄聖誕專區");
 cats.forEach(c=>{const t=el("button",c); t.type="button"; t.className="gm-tab"+(c===curCat?" on":""); t.onclick=()=>{curCat=c; tabs.querySelectorAll(".gm-tab").forEach(x=>x.classList.toggle("on",x===t)); secs.forEach(s=>s.style.display=(c==="全部"||s.dataset.gmCat===c||(c==="🎄聖誕專區"&&s.dataset.gmCat==="🎒道具"))?"":"none"); if(c==="🎄聖誕專區")setTimeout(()=>[...box.querySelectorAll("h3,b")].find(x=>x.textContent.includes("聖誕專區"))?.scrollIntoView({block:"start"}),50); picker.style.display=(c==="🎒道具"||c==="🎰扭蛋"||c==="🎄聖誕專區"||c==="全部")?"":"none"; render(); box.scrollTop=0;}; tabs.append(t);});
 pq.addEventListener("input",render);
 const search=box.querySelector("input[type=search]");
 if(search){search.after(tabs,picker);}else{box.prepend(tabs,picker);}
 secs.forEach(s=>s.style.display=s.dataset.gmCat===curCat?"":"none");
 render();
}

// fix79: GM 直接強化 +10 與詞綴重刷（只給達令，面板已限 GM_ADMIN_EMAIL）
const gmFix91SkillByChar = c => ({Nekopp:"finger_offensive",Meowpp:"arrow_vulcan",Neko:"rapid_shower",Dogpp:"back_stab"})[c?.name] || ({monk:"finger_offensive",champion:"finger_offensive",bard:"arrow_vulcan",gypsy:"arrow_vulcan",clown:"arrow_vulcan",gunslinger:"rapid_shower",rogue:"back_stab",stalker:"back_stab"})[c?.advancedJob||c?.job] || "basic";
const gmFix79Affixes = (quality, tier, skill="basic") => { const q = Math.min(5, Math.max(0, Math.floor(Number(quality)) || 0)); const t = Math.min(4, Math.max(1, Math.floor(Number(tier)) || 1)); const out = []; if (q >= 1) out.push({ stat: "str", value: 8 * t }); if (q >= 3) out.push({ stat: "agi", value: 8 * t }); if (q >= 2) out.push({ stat: "crit", value: 4 * t }); if (q >= 3) out.push({ stat: "flee", value: 5 * t }); if (q >= 4) out.push({ stat: "skill", skill, value: (7 * t) / 100 }); return out; };
const gmFix79Apply = (account, characters, mode) => { const inv = [...(Array.isArray(account?.inventory) ? account.inventory : []), ...(Array.isArray(characters) ? characters.flatMap(c => Array.isArray(c?.inventory) ? c.inventory : []) : [])]; const byUid = new Map(inv.filter(x => x && typeof x === "object" && x.uid).map(x => [String(x.uid), x])); const seen = new Set(); const done = []; for (const c of (Array.isArray(characters) ? characters : [])) { if (!c || typeof c !== "object" || !c.equipped) continue; let touched = false; for (const [slot, v] of Object.entries(c.equipped)) { if (!v) continue; const targets = []; if (typeof v === "object") { targets.push(v); if (v.uid && byUid.has(String(v.uid)) && byUid.get(String(v.uid)) !== v) targets.push(byUid.get(String(v.uid))); } else if (byUid.has(String(v))) targets.push(byUid.get(String(v))); for (const item of targets) { if (seen.has(item)) continue; seen.add(item); if (mode === "refine" || mode === "both" || mode === "bothMain") item.refine = 10; if (mode === "affix" || mode === "both" || mode === "main" || mode === "bothMain") item.affixes = gmFix79Affixes(item.quality ?? 5, item.tier ?? 4, mode==="main"||mode==="bothMain" ? gmFix91SkillByChar(c) : "basic"); if(mode==="bothMain"){item.quality=5;item.tier=4;item.refine=10;item.affixes=gmFix79Affixes(5,4,gmFix91SkillByChar(c));} } if (targets.length) { touched = true; done.push(`${c.name || "?"} ${slot} ${targets[0].itemId ?? targets[0].id ?? ""} +${targets[0].refine ?? 0}`); } } if (touched) c._syncAt = Date.now(); } return done; };

// fix80: GM 外觀全解鎖（只給達令，面板已限 GM_ADMIN_EMAIL）
// 目錄以遊戲本體 en 為準（soul_linker 暴露 __roCosmeticCatalogIds，含擊殺成就22/燈籠扭蛋49/聖誕28/掉落/收藏武器盾牌）；
// 染色存 achievements.v1.dyes（Bronze Sentry/Blood Savage/Black Guard/Shadow）。
const gmFix80Dyes = ["Bronze Sentry", "Blood Savage", "Black Guard", "Shadow"];
const gmFix80Apply = (cosmetics, achievements, catalogIds) => { const ids = [...new Set((Array.isArray(catalogIds) ? catalogIds : []).map(Number).filter(n => Number.isInteger(n) && n > 0))]; const cos = cosmetics && typeof cosmetics === "object" ? cosmetics : {}; const before = new Set((Array.isArray(cos.owned) ? cos.owned : []).filter(n => Number.isInteger(n))); cos.owned = [...new Set([...before, ...ids])]; if (!cos.worn || typeof cos.worn !== "object") cos.worn = {}; const ach = achievements && typeof achievements === "object" ? achievements : {}; const dyesBefore = new Set(Array.isArray(ach.dyes) ? ach.dyes : []); ach.dyes = [...new Set([...dyesBefore, ...gmFix80Dyes])]; return { cosmetics: cos, achievements: ach, catalog: ids.length, ownedBefore: before.size, ownedAfter: cos.owned.length, dyesBefore: dyesBefore.size, dyesAfter: ach.dyes.length }; };

// fix81: GM 轉職（只給達令，面板已限 GM_ADMIN_EMAIL）跳過轉職任務/關卡
// 舞孃 = job "bard" + look.gender "f"（與吟遊詩人共用技能天賦樹），進階 gypsy 冷豔舞姬
const gmFix81Jobs = [["swordsman","劍士"],["mage","魔法師"],["archer","弓箭手"],["acolyte","服事"],["thief","盜賊"],["merchant","商人"],["taekwon","跆拳少年"],["ninja","忍者"],["gunslinger","神槍手"],["knight","騎士"],["crusader","十字軍"],["wizard","巫師"],["sage","賢者"],["hunter","獵人"],["bard","吟遊詩人/舞孃(女)"],["priest","祭司"],["monk","武僧"],["assassin","刺客"],["rogue","流氓"],["blacksmith","鐵匠"],["alchemist","鍊金術師"],["star_gladiator","拳聖"],["soul_linker","悟靈士"]];
const gmFix81Adv = {knight:"lord_knight",crusader:"paladin",wizard:"high_wizard",sage:"professor",hunter:"sniper",bard:"clown",priest:"high_priest",monk:"champion",assassin:"assassin_cross",rogue:"stalker",blacksmith:"whitesmith",alchemist:"creator",star_gladiator:"awakened_star_gladiator",soul_linker:"awakened_soul_linker"};
const gmFix81Apply = (character, jobId, gender) => { if (!character || typeof character !== "object") return null; const job = gmFix81Jobs.some(([id]) => id === jobId) ? jobId : null; if (!job) return null; const before = character.job; character.job = job; character.look = character.look && typeof character.look === "object" ? character.look : {}; if (gender === "f" || gender === "m") character.look.gender = gender; character.level = 99; character.jobLevel = 167; character.exp = 0; character.jobExp = 0; character.gmSpecUnlock = true; character.spec = 0; character.secondarySpec = 1; character.tertiarySpec = 2; character.talents = {}; if (Array.isArray(character.skills)) character.skills = []; const adv = job === "bard" && character.look.gender === "f" ? "gypsy" : gmFix81Adv[job]; if (adv) { character.advancedJob = adv; character.glastRescued = true; } else { delete character.advancedJob; } character._syncAt = Date.now(); return { name: character.name || "?", before, job, gender: character.look.gender, advancedJob: character.advancedJob || null }; };
function injectGmExtras(overlay) {
  if (!overlay || overlay.dataset.gmExtras) return;
  const box = overlay.firstElementChild;
  if (!box) return;
  overlay.dataset.gmExtras = "1";
  const sections = () => [...box.querySelectorAll(":scope > div")].filter((d) => d.id === "gmXmasGacha" || d.firstElementChild?.tagName === "B" || d.firstElementChild?.tagName === "H3");
  const gmSearch = el("input");
  gmSearch.type = "search";
  gmSearch.placeholder = "搜尋全部道具名稱／ID 或分區：聖誕、許願襪、白蛇、25764、扭蛋、卡片、裝備、稱號…";
  gmSearch.style.cssText = "width:100%;padding:8px;border-radius:8px;border:1px solid #555;background:#1c1c22;color:#fff;margin-top:8px";
  gmSearch.addEventListener("input", () => {
    const q = gmSearch.value.trim().toLowerCase();
    for (const s of sections()) { const hit=!q||s.textContent.toLowerCase().includes(q)||(q==="蛇王"&&s.textContent.includes("25764")); s.style.display=hit?"":"none"; s.style.outline=q&&hit?"2px solid #7dff8a":""; if(q&&hit){s.querySelectorAll("select").forEach(sel=>{const o=[...sel.options].find(o=>o.textContent.toLowerCase().includes(q)||(q==="蛇王"&&o.value==="25764")); if(o){sel.value=o.value; sel.dispatchEvent(new Event("change",{bubbles:true}));}});}}
  });
  const first = sections()[0];
  if (first) box.insertBefore(gmSearch, first); else box.append(gmSearch); const gmSummary = el("div", `全部道具都可新增：素材 ${MATERIALS.length} 件 · 轉蛋/扭蛋 ${GACHA_BALLS.length} 件 · 卡片 ${CARDS.length} 件 · 裝備 ${sections().find((s) => s.firstElementChild.textContent.startsWith("裝備"))?.querySelector("select")?.options.length ?? 0} 件 · 聖誕專區 9 件（下方，只是其中一區）；改錢/道具/等級/經驗/稱號後按上方綠色列「套用修改」即時生效，留在選單可連續加，不重載、不重新登入、不跳下載`, "font-size:12px;opacity:.85;margin-top:6px"); box.insertBefore(gmSummary, gmSearch.nextSibling);
  const wrap = el("div", null, "border-top:1px solid #333;padding-top:10px;margin-top:10px");
  wrap.append(el("b", "轉蛋/扭蛋"));
  const select = gachaSelect();
  const qty = numInput(10);
  wrap.append(gmExtraRow(el("span", "扭蛋球"), select, qty, gmExtraButton("發給自己", () => {
    const n = amount(qty);
    if (!n) return;
    
    try { backupLocal(); } catch {}
    const account = readJSON(accountKey, {});
    account.materials ??= {};
    account.materials[select.value] = Math.max(0, (account.materials[select.value] ?? 0) + n);
    progressStorage.setItem(slotProgressKey(accountKey), JSON.stringify(account));
    window.dispatchEvent(new CustomEvent("ro-survivors:gm-applied")); window.dispatchEvent(new Event("ro-local-save-replaced")); window.dispatchEvent(new StorageEvent("storage")); let st = document.getElementById("gm-instant-status"); if (!st) { st = document.createElement("div"); st.id = "gm-instant-status"; st.style.cssText = "color:#7dff8a;font-weight:700;margin-top:6px"; wrap.append(st); } st.textContent = `✅ 已即時發給自己：${select.selectedOptions[0]?.textContent} ×${n}（目前 ${account.materials[select.value] || 0}，留在選單可繼續加）`;
  })));
  wrap.append(el("div", "全服發放請用下方「全服發放」區的轉蛋列。", "font-size:12px;opacity:.75;margin-top:4px"));
  // fix72: 三分支全滿只給達令（GM 面板本身已限 GM_ADMIN_EMAIL 登入）
  const specWrap = el("div", null, "border-top:1px solid #333;padding-top:10px;margin-top:10px");
  specWrap.append(el("b", "三分支全滿（只給達令）"));
  const specStatus = el("div", "", "font-size:12px;opacity:.85;margin-top:4px");
  specWrap.append(gmExtraRow(el("span", "目前所有角色解鎖三專精"), gmExtraButton("解鎖三分支", () => {
    try { backupLocal(); } catch {}
    const characters = readJSON(charactersKey, []);
    let n = 0;
    for (const c of characters) { if (c && typeof c === "object") { c.gmSpecUnlock = true; if (![0,1,2].includes(c.spec)) c.spec = 1; const used = [c.spec]; c.secondarySpec = [0,1,2].find(b => !used.includes(b)); used.push(c.secondarySpec); c.tertiarySpec = [0,1,2].find(b => !used.includes(b)); c._syncAt = Date.now(); n++; } }
    progressStorage.setItem(slotProgressKey(charactersKey), JSON.stringify(characters));
    try { localStorage.setItem(charactersKey, JSON.stringify(characters)); } catch {}
    window.dispatchEvent(new CustomEvent("ro-survivors:gm-applied")); window.dispatchEvent(new Event("ro-local-save-replaced")); window.dispatchEvent(new StorageEvent("storage"));
    specStatus.textContent = `✅ 已解鎖 ${n} 個角色三分支（gmSpecUnlock），spec/secondary/tertiary 已寫入並蓋同步戳，重新整理後進角色面板把三分支天賦點滿（預算與路徑鎖已拆）。`;
  })));
  specWrap.append(specStatus);
  wrap.append(specWrap);
  // fix79: 已裝備直接 +10 / 詞綴重刷 STR+AGI 最高（只給達令）
  const fix79Wrap = el("div", null, "border-top:1px solid #333;padding-top:10px;margin-top:10px");
  fix79Wrap.append(el("b", "裝備強化（只給達令）"));
  const fix79Status = el("div", "", "font-size:12px;opacity:.85;margin-top:4px;white-space:pre-wrap");
  const fix79Run = mode => { try { backupLocal(); } catch {} const account = readJSON(accountKey, {}); const characters = readJSON(charactersKey, []); const done = gmFix79Apply(account, characters, mode); if (!done.length) { fix79Status.textContent = "找不到已裝備裝備（equipped 無物件/uid 對不到倉庫），未修改。"; return; } progressStorage.setItem(slotProgressKey(accountKey), JSON.stringify(account)); progressStorage.setItem(slotProgressKey(charactersKey), JSON.stringify(characters)); try { localStorage.setItem(accountKey, JSON.stringify(account)); localStorage.setItem(charactersKey, JSON.stringify(characters)); } catch {} window.dispatchEvent(new CustomEvent("ro-survivors:gm-applied")); window.dispatchEvent(new Event("ro-local-save-replaced")); window.dispatchEvent(new StorageEvent("storage")); fix79Status.textContent = `✅ fix79 已套用 ${done.length} 槽（${mode === "refine" ? "精煉+10" : mode === "affix" ? "詞綴STR+AGI最高" : mode === "bothMain" ? "T4Q5+10+主技能第五格最強" : "+10+詞綴最高"}）：\n` + done.join("\n") + "\n請重新整理看 GS，不要再按舊的待套用（會覆蓋）。"; };
  fix79Wrap.append(gmExtraRow(el("span", "目前角色已裝備"), gmExtraButton("已裝備精煉設+10", () => fix79Run("refine")), gmExtraButton("詞綴重刷STR/AGI", () => fix79Run("affix")), gmExtraButton("一鍵+10+詞綴最高", () => fix79Run("both")), gmExtraButton("一鍵+10+主技能最強(fix100)", () => fix79Run("bothMain"))));
  fix79Wrap.append(fix79Status);
  wrap.append(fix79Wrap);
  // fix80: 外觀全解鎖（只給達令）
  const fix80Wrap = el("div", null, "border-top:1px solid #333;padding-top:10px;margin-top:10px");
  fix80Wrap.append(el("b", "外觀全解鎖（只給達令）"));
  const fix80Status = el("div", "", "font-size:12px;opacity:.85;margin-top:4px;white-space:pre-wrap");
  fix80Wrap.append(gmExtraRow(el("span", "全部造型+特殊染色"), gmExtraButton("外觀全解鎖", () => {
    const catalogIds = typeof window.__roCosmeticCatalogIds === "function" ? window.__roCosmeticCatalogIds() : [];
    if (!catalogIds.length) { fix80Status.textContent = "找不到外觀目錄（遊戲本體未載入完），未修改。請進城鎮後再開 GM 面板按一次。"; return; }
    try { backupLocal(); } catch {}
    const result = gmFix80Apply(readJSON("ro-survivors.cosmetics.v1", {}), readJSON("ro-survivors.achievements.v1", {}), catalogIds);
    progressStorage.setItem(slotProgressKey("ro-survivors.cosmetics.v1"), JSON.stringify(result.cosmetics));
    progressStorage.setItem(slotProgressKey("ro-survivors.achievements.v1"), JSON.stringify(result.achievements));
    try { localStorage.setItem("ro-survivors.cosmetics.v1", JSON.stringify(result.cosmetics)); localStorage.setItem("ro-survivors.achievements.v1", JSON.stringify(result.achievements)); } catch {}
    window.dispatchEvent(new CustomEvent("ro-survivors:gm-applied")); window.dispatchEvent(new Event("ro-local-save-replaced")); window.dispatchEvent(new StorageEvent("storage"));
    fix80Status.textContent = `✅ fix80 外觀全解鎖：目錄 ${result.catalog} 件，owned ${result.ownedBefore}→${result.ownedAfter}，特殊染色 ${result.dyesBefore}→${result.dyesAfter}（Bronze Sentry/Blood Savage/Black Guard/Shadow）。\n城鎮等上傳後重新整理，看外觀頁數字全滿；不要再按舊的待套用（會覆蓋）。`;
  })));
  fix80Wrap.append(fix80Status);
  wrap.append(fix80Wrap);

  // fix81: GM 轉職（只給達令）選角色+職業，跳過任務直接 Lv99/Job167/三分支
  const fix81Wrap = el("div", null, "border-top:1px solid #333;padding-top:10px;margin-top:10px");
  fix81Wrap.append(el("b", "GM轉職（只給達令）"));
  const fix81Status = el("div", "選角色與職業按轉職，跳過轉職任務/關卡：Lv99、Job167、三分支解鎖、天賦清空重點。舞孃選「吟遊詩人/舞孃(女)」+女性。", "font-size:12px;opacity:.85;margin-top:4px;white-space:pre-wrap");
  const fix81Chars = el("select"); const fix81JobsSel = el("select"); const fix81Gender = el("select");
  for (const [v,t] of [["f","女性(舞孃)"],["m","男性"]]) { const o=el("option",t); o.value=v; fix81Gender.append(o); }
  for (const [id,t] of gmFix81Jobs) { const o=el("option",`${t} (${id})`); o.value=id; fix81JobsSel.append(o); }
  fix81JobsSel.value = "bard";
  const fix81Refresh = () => { const chars = readJSON(charactersKey, []); fix81Chars.innerHTML=""; chars.forEach((c,i)=>{ const o=el("option",`${c.name||"?"}（${c.job} Lv${c.level??1}/Job${c.jobLevel??1}）`); o.value=i; fix81Chars.append(o); }); if (chars.length>2) fix81Chars.value = String(chars.length-1); };
  fix81Refresh();
  fix81Wrap.append(gmExtraRow(fix81Chars, fix81JobsSel, fix81Gender, gmExtraButton("GM轉職", () => {
    try { backupLocal(); } catch {}
    const characters = readJSON(charactersKey, []);
    const character = characters[Number(fix81Chars.value)];
    const r = gmFix81Apply(character, fix81JobsSel.value, fix81Gender.value);
    if (!r) { fix81Status.textContent = "找不到角色或職業，未修改。"; return; }
    progressStorage.setItem(slotProgressKey(charactersKey), JSON.stringify(characters));
    try { localStorage.setItem(charactersKey, JSON.stringify(characters)); } catch {}
    window.dispatchEvent(new CustomEvent("ro-survivors:gm-applied")); window.dispatchEvent(new Event("ro-local-save-replaced")); window.dispatchEvent(new StorageEvent("storage"));
    fix81Refresh();
    fix81Status.textContent = `✅ fix81 已轉職：${r.name} ${r.before}→${r.job}${r.job==="bard"&&r.gender==="f"?"（舞孃）":""} Lv99/Job167 三分支解鎖${r.advancedJob?` 進階${r.advancedJob}`:""}。\n城鎮等上傳後重新整理，進角色面板點天賦；不要再按舊的待套用（會覆蓋）。`;
  })));
  fix81Wrap.append(fix81Status);
  wrap.append(fix81Wrap);
  const cardsSection = sections().find((s) => s.firstElementChild.textContent === "卡片");
  if (cardsSection) box.insertBefore(wrap, cardsSection); else box.append(wrap);
  const grants = sections().find((s) => s.firstElementChild.textContent.startsWith("全服發放"));
  if (grants) {
    const grantGachaSelect = gachaSelect();
    const grantGachaQty = numInput(0);
    const grantStatus = el("div", "", "font-size:12px;opacity:.85");
    grants.append(gmExtraRow(el("span", "轉蛋/扭蛋（全服）"), grantGachaSelect, grantGachaQty, gmExtraButton("全服發放轉蛋", async () => {
      const n = amount(grantGachaQty);
      if (n <= 0) { grantStatus.textContent = "數量要大於 0"; return; }
      if (!confirm(`全服發放 ${grantGachaSelect.selectedOptions[0]?.textContent} ×${n}？所有玩家登入後領取。`)) return;
      try {
        const client = await gmSupabaseClient();
        const { error } = await client.from("grants").insert({
          title: "GM達令全服發放（轉蛋）",
          payload: { materials: { [grantGachaSelect.value]: n } },
        });
        grantStatus.textContent = error ? `發放失敗：${error.message}` : "已發放，所有玩家登入後領取。";
      } catch (e) { grantStatus.textContent = `發放失敗：${e?.message ?? e}`; }
    })));
    grants.append(grantStatus); const playerSec = sections().find((s) => s.firstElementChild.textContent.startsWith("玩家管理")); if (playerSec && !playerSec.querySelector("#gmTargetGrant")) { const tg = el("div", null, "margin-top:8px;border-top:1px solid #333;padding-top:8px"); tg.id = "gmTargetGrant"; const tgEmail = document.createElement("input"); tgEmail.type = "email"; tgEmail.placeholder = "指定玩家信箱"; tgEmail.style.cssText = "width:100%;box-sizing:border-box;margin-bottom:6px"; const tgSelect = document.createElement("select"); for (const [id, label] of [...MATERIALS, ...GACHA_BALLS]) { const o = document.createElement("option"); o.value = id; o.textContent = label; tgSelect.append(o); } const tgQty = numInput(1); const tgStatus = el("div", "", "font-size:12px;opacity:.85"); tg.append(el("div", "幫指定玩家改東西（發道具到該玩家帳號，登入後領取）", "font-size:12px;opacity:.85;margin-bottom:6px"), tgEmail, gmExtraRow(el("span", "道具（素材/轉蛋）"), tgSelect, tgQty, gmExtraButton("發給該玩家", async () => { const email = tgEmail.value.trim().toLowerCase(); const n = amount(tgQty); if (!email || !n) { tgStatus.textContent = "請填玩家信箱與數量"; return; } if (!confirm(`發給 ${email}：${tgSelect.selectedOptions[0]?.textContent} ×${n}？`)) return; try { const client = await gmSupabaseClient(); const { error } = await client.from("grants").insert({ title: "GM達令指定發放", payload: { targetEmail: email, materials: { [tgSelect.value]: n } } }); tgStatus.textContent = error ? `發放失敗：${error.message}` : `已發給 ${email}，對方登入後領取。`; } catch (e) { tgStatus.textContent = `發放失敗：${e?.message ?? e}`; } })), tgStatus); playerSec.append(tg); }
  }
}
new MutationObserver(() => (()=>{const p=document.getElementById("gm-panel"); injectGmExtras(p); try{gmEnhance(p?.querySelector(":scope > div")||p);}catch(e){console.warn("gmEnhance",e);}})()).observe(document.body, { childList: true });
// ===== 🎄 薑餅城雪夜祭轉蛋（GM 自訂）=====
// 活動道具可搜尋發放（自己/全服）；獎池與機率保存到雲端 grants 的設定列
// （active=false，不會被全服發放領取），其他玩家開啟遊戲時同步到本機後
// 自動重新載入一次套用。雲端讀不到時退回本機保存值，再退回上游預設。
const XMAS_GM_ITEMS = [
  [25764, "25764 🐍 白蛇扭蛋球（白素貞／蛇王）"], [25761, "25761 🎊 節慶扭蛋球"], [12355, "12355 🎁 聖誕節禮物（薑餅城扭蛋球）"],
  [22685, "22685 🎁 冰暴騎士的禮物（扭蛋球）"],
  [7036, "7036 🎁 卡崙之牙（扭蛋球）"],
  [7219, "7219 🧦 許願襪"],
  [6098, "6098 ❄️ 雪的結晶（聖誕節禮物碎片）"],
  [12812, "12812 ❄️ 冰霜碎片（冰暴騎士碎片）"],
  [6256, "6256 ❄️ 碎冰塊（卡崙之牙碎片）"],
];
const XMAS_BALL_LABEL = { 3: "12355 🎁 聖誕節禮物", 4: "22685 🎁 冰暴騎士的禮物", 5: "7036 🎁 卡崙之牙" };
async function xmasCfgModule() { return import("./standalone-xmas-gacha-config.js"); }
async function xmasFetchCloudConfig() {
  const mod = await xmasCfgModule();
  const client = await gmSupabaseClient();
  if (!client) return { mod, row: null, config: null };
  const { data, error } = await client.from("grants").select("id,title,payload,active,created_at")
    .eq("title", mod.XMAS_GACHA_CLOUD_TITLE).order("created_at", { ascending: false }).limit(1);
  if (error) throw error;
  const row = data && data[0] ? data[0] : null;
  const config = row && row.payload && row.payload.xmasGachaConfig
    ? mod.sanitizeXmasGachaConfig(row.payload.xmasGachaConfig) : null;
  return { mod, client, row, config };
}
async function xmasSyncCloudConfig() {
  try {
    const { mod, config } = await xmasFetchCloudConfig();
    if (!config) return;
    const local = mod.loadXmasGachaConfig();
    if (JSON.stringify(local) === JSON.stringify(config)) return;
    mod.saveXmasGachaConfigLocal(config);
    const guard = "ro-xmas-gacha-synced:" + JSON.stringify(config).length + ":" + (config.cardRates[3] + "-" + config.cardRates[4] + "-" + config.cardRates[5]);
    if (sessionStorage.getItem(guard)) return;
    sessionStorage.setItem(guard, "1"); location.reload();
  } catch {}
}
function xmasEl(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
async function injectXmasGachaGm(panel) {
  if (!panel || panel.querySelector("#gmXmasGacha")) return;
  const mod = await xmasCfgModule();
  let current = mod.loadXmasGachaConfig();
  let source = "本機保存值（尚無雲端設定時為上游預設）";
  const wrap = xmasEl("div", "section"); wrap.id = "gmXmasGacha"; wrap.style.cssText = "border:1px solid #4a6b4f;border-radius:10px;padding:10px;margin:10px 0;background:#123524;color:#eaffea;max-height:70vh;overflow:auto;width:100%;box-sizing:border-box;flex:0 0 100%";
  wrap.append(xmasEl("h3", null, "🎄 薑餅城雪夜祭轉蛋（GM 自訂）"));
  const status = xmasEl("div", "hint", "讀取雲端設定中…"); wrap.append(status);
  // ① 活動道具發放（可搜尋）
  wrap.append(xmasEl("h4", null, "① 活動道具發放"));
  const search = xmasEl("input", "input"); search.type = "search"; search.placeholder = "搜尋道具名稱或編號（例：許願襪 / 7219）";
  const itemSel = xmasEl("select", "select");
  const qty = xmasEl("input", "input"); qty.type = "number"; qty.min = "-9999"; qty.max = "9999"; qty.value = "10";
  const renderItems = () => {
    const q = search.value.trim().toLowerCase(); itemSel.innerHTML = "";
    for (const [id, name] of XMAS_GM_ITEMS) {
      if (q && !(name.toLowerCase().includes(q) || String(id).includes(q))) continue;
      const o = xmasEl("option", null, name); o.value = String(id); itemSel.append(o);
    }
    if (!itemSel.options.length) { const o = xmasEl("option", null, "（查無道具）"); o.value = ""; itemSel.append(o); }
  };
  search.addEventListener("input", renderItems); renderItems();
  const selfBtn = xmasEl("button", "btn", "發給自己");
  const allBtn = xmasEl("button", "btn", "全服發放");
  selfBtn.onclick = () => {
    const id = itemSel.value; const n = Math.max(1, Math.min(9999, Math.trunc(Number(qty.value) || 0)));
    if (!id) return;
    if (!confirm("發給自己 " + itemSel.selectedOptions[0].textContent + " ×" + n + "？即時生效，不重載。")) return;
    try {
      const acc = JSON.parse(progressStorage.getItem(slotProgressKey(accountKey)) || "{}");
      acc.materials = acc.materials || {};
      acc.materials[id] = (Number(acc.materials[id]) || 0) + n;
      localStorage.setItem("ro-survivors.gm-backup.v1", JSON.stringify({ at: new Date().toISOString(), account: progressStorage.getItem(slotProgressKey(accountKey)), characters: localStorage.getItem(charactersKey) }));
      progressStorage.setItem(slotProgressKey(accountKey), JSON.stringify(acc));
      alert("✅ 已即時發放，留在選單可繼續加。"); window.dispatchEvent(new StorageEvent("storage",{key:accountKey,newValue:progressStorage.getItem(slotProgressKey(accountKey))}));
    } catch (e) { alert("發放失敗：" + e.message); }
  };
  allBtn.onclick = async () => {
    const id = itemSel.value; const n = Math.max(1, Math.min(9999, Math.trunc(Number(qty.value) || 0)));
    if (!id) return;
    if (!confirm("全服發放 " + itemSel.selectedOptions[0].textContent + " ×" + n + "？所有玩家下次登入自動領取。")) return;
    try {
      const client = await gmSupabaseClient();
      const { error } = await client.from("grants").insert({ title: "🎄 薑餅城雪夜祭", payload: { materials: { [id]: n } }, active: true });
      if (error) throw error;
      alert("全服發放成功。");
    } catch (e) { alert("全服發放失敗：" + e.message); }
  };
  const row1 = xmasEl("div", "row"); row1.append(search);
  const row2 = xmasEl("div", "row"); row2.append(itemSel, qty, selfBtn, allBtn);
  wrap.append(row1, row2, xmasEl("div", "hint", "含扭蛋球、許願襪與三種碎片；發給自己即時生效、不重載，全服發放走既有 grants。"));
  // ② 獎池與機率
  wrap.append(xmasEl("h4", null, "② 轉蛋獎池與機率（保存後全服生效）"));
  wrap.append(xmasEl("div", "hint", "造型每行一件：編號 部位（head_top 頭上 / head_mid 頭中 / head_low 頭下 / garb 披肩）。卡片編號以逗號或空白分隔，留空＝該球不出卡。機率填百分比。"));
  const fields = {};
  for (const ball of [3, 4, 5]) {
    const det = xmasEl("details"); det.open = true;
    det.append(xmasEl("summary", null, XMAS_BALL_LABEL[ball] + "（球 " + ball + "）"));
    const cosTa = xmasEl("textarea", "input"); cosTa.rows = 6; cosTa.style.width = "100%"; cosTa.spellcheck = false;
    const cardTa = xmasEl("textarea", "input"); cardTa.rows = 2; cardTa.style.width = "100%"; cardTa.spellcheck = false;
    const rateIn = xmasEl("input", "input"); rateIn.type = "number"; rateIn.min = "0"; rateIn.max = "100"; rateIn.step = "0.1";
    const costIn = xmasEl("input", "input"); costIn.type = "number"; costIn.min = "1"; costIn.max = "999"; costIn.step = "1";
    const r1 = xmasEl("div", "row"); r1.append(xmasEl("span", "label", "造型獎池"), cosTa);
    const r2 = xmasEl("div", "row"); r2.append(xmasEl("span", "label", "卡片獎池"), cardTa);
    const r3 = xmasEl("div", "row"); r3.append(xmasEl("span", "label", "卡片機率 %"), rateIn, xmasEl("span", "label", "許願襪兌換碎片數"), costIn);
    det.append(r1, r2, r3); wrap.append(det);
    fields[ball] = { cosTa, cardTa, rateIn, costIn };
  }
  const stockIn = xmasEl("input", "input"); stockIn.type = "number"; stockIn.min = "0"; stockIn.max = "100"; stockIn.step = "1";
  const stockRow = xmasEl("div", "row");
  stockRow.append(xmasEl("span", "label", "許願襪保底卡崙機率 %（預設 100）"), stockIn);
  wrap.append(stockRow);
  const fillForm = (cfg) => {
    for (const ball of [3, 4, 5]) {
      fields[ball].cosTa.value = (cfg.cosmetics[ball] || []).map((e) => e.id + " " + e.slot).join("\n");
      fields[ball].cardTa.value = (cfg.cards[ball] || []).join(", ");
      fields[ball].rateIn.value = String(Math.round(cfg.cardRates[ball] * 1000) / 10);
      fields[ball].costIn.value = String(cfg.stockCosts[ball]);
    }
    stockIn.value = String(Math.round(cfg.stockChance * 1000) / 10);
  };
  const readForm = () => {
    const cfg = { v: 1, cosmetics: {}, cards: {}, cardRates: {}, stockCosts: {}, stockChance: Number(stockIn.value) / 100 };
    for (const ball of [3, 4, 5]) {
      cfg.cosmetics[ball] = fields[ball].cosTa.value.split(/\n+/).map((line) => {
        const m = line.trim().match(/^(\d+)\s+(head_top|head_mid|head_low|garb)$/);
        return m ? { id: Number(m[1]), slot: m[2] } : null;
      }).filter(Boolean);
      cfg.cards[ball] = fields[ball].cardTa.value.split(/[^0-9]+/).filter(Boolean).map(Number);
      cfg.cardRates[ball] = Number(fields[ball].rateIn.value) / 100;
      cfg.stockCosts[ball] = Number(fields[ball].costIn.value);
    }
    return mod.sanitizeXmasGachaConfig(cfg);
  };
  fillForm(current);
  const saveBtn = xmasEl("button", "btn", "保存並套用（雲端）");
  const resetBtn = xmasEl("button", "btn", "還原上游預設");
  const saveConfig = async (cfg, label) => {
    const clean = mod.sanitizeXmasGachaConfig(cfg);
    let cloudOk = false;
    try {
      const { client, row } = await xmasFetchCloudConfig();
      const payload = { materials: {}, xmasGachaConfig: clean };
      const res = row
        ? await client.from("grants").update({ payload, active: false }).eq("id", row.id)
        : await client.from("grants").insert({ title: mod.XMAS_GACHA_CLOUD_TITLE, payload, active: false });
      if (res.error) throw res.error;
      cloudOk = true;
    } catch (e) { status.textContent = "雲端保存失敗（" + e.message + "），僅保存本機。"; }
    mod.saveXmasGachaConfigLocal(clean);
    status.textContent = label + (cloudOk ? "已保存到雲端，重新載入套用…" : "僅保存本機，重新載入套用…");
    window.dispatchEvent(new CustomEvent("ro-survivors:gm-applied")); window.dispatchEvent(new Event("ro-local-save-replaced")); window.dispatchEvent(new StorageEvent("storage")); let st = document.getElementById("gm-instant-status"); if (!st) { st = document.createElement("div"); st.id = "gm-instant-status"; st.style.cssText = "color:#7dff8a;font-weight:700;margin-top:6px"; wrap.append(st); } st.textContent = `✅ 已即時發給自己：${select.selectedOptions[0]?.textContent} ×${n}（目前 ${account.materials[select.value] || 0}，留在選單可繼續加）`;
  };
  saveBtn.onclick = () => { status.textContent = "保存中…"; saveConfig(readForm(), "轉蛋設定"); };
  resetBtn.onclick = () => { status.textContent = "還原中…"; saveConfig(mod.XMAS_GACHA_DEFAULT, "上游預設"); };
  const btnRow = xmasEl("div", "row"); btnRow.append(saveBtn, resetBtn);
  wrap.append(btnRow);
  const anchor = [...panel.children].find((c) => c.querySelector && c.querySelector("b") && c.querySelector("b").textContent.includes("扭蛋"));
  const gmBox = panel.firstElementChild || panel; const applySec = [...gmBox.children].find((c) => c.firstElementChild?.tagName === "B" && c.firstElementChild.textContent.trim() === "套用"); if (applySec) gmBox.insertBefore(wrap, applySec); else gmBox.append(wrap); gmBox.scrollTop = 0;
  /* panel.append above */
  try {
    const { config } = await xmasFetchCloudConfig();
    if (config) { current = config; source = "雲端設定（全服同步）"; fillForm(current); }
  } catch {}
  status.textContent = "目前顯示：" + source + "。保存後寫入雲端，其他玩家開啟遊戲時同步並自動重新載入一次；雲端讀不到時只影響本機。";
}
const xmasGmObserver = new MutationObserver(() => {
  const panel = document.querySelector("#gm-panel");
  if (panel) injectXmasGachaGm(panel).catch(() => {});
});
xmasGmObserver.observe(document.documentElement, { childList: true, subtree: true });
xmasSyncCloudConfig();
function gmSyncBar(box){const t=box.querySelector("#gmBarText");if(!t)return;const p=box.querySelector("#gmPendingBox")||[...box.querySelectorAll("div")].find(d=>!d.closest("#gmApplyBar")&&/^(待套用|尚無待套用)/.test(d.textContent));t.textContent=p?p.textContent:"還沒改任何東西";}
function gmSimplifyUi(){
const btns=[...document.querySelectorAll("button")].filter(b=>["GM","GM選單"].includes(b.textContent.trim()));
btns.forEach((b,i)=>{if(i>0)b.remove();else b.textContent="GM選單";});
const panel=document.querySelector("#gm-panel");if(!panel)return;const box=panel.firstElementChild;if(!box)return;
const h=box.firstElementChild;if(h&&h.textContent.includes("GM"))h.textContent="GM選單（達令專用）";
const xh=[...box.querySelectorAll("h3")].find(x=>(x.textContent.includes("聖誕")||x.textContent.includes("薑餅城")));if(xh)xh.textContent="🎄 聖誕專區（同一個 GM 選單裡的一區）";
if(box.querySelector("#gmApplyBar")){gmSyncBar(box);return;}
const bar=document.createElement("div");bar.id="gmApplyBar";bar.style.cssText="position:sticky;top:0;z-index:5;background:#14532d;border:1px solid #22c55e;border-radius:8px;padding:8px;margin:8px 0;display:flex;gap:8px;align-items:center";
const txt=document.createElement("span");txt.id="gmBarText";txt.style.cssText="flex:1;font-size:13px";txt.textContent="還沒改任何東西";
const btn=document.createElement("button");btn.textContent="✅ 套用修改";btn.style.cssText="background:#22c55e;color:#052e16;font-weight:bold;padding:8px 14px;border-radius:6px";
btn.onclick=()=>{const allBtn=[...box.querySelectorAll("button")].find(x=>x.textContent.trim()==="全部");if(allBtn)allBtn.click();const a=[...box.querySelectorAll("button")].find(x=>x!==btn&&(x.textContent.includes("套用並重新載入")||x.textContent.includes("套用（自動備份")||x.textContent.includes("套用（即時生效）")||x.textContent.includes("套用（即時生效）")));if(a)a.click();};
bar.append(txt,btn);
const guide=document.createElement("div");guide.style.cssText="font-size:13px;margin:8px 0";guide.textContent="用法：①在下面改錢/道具/等級/稱號，按該區的加入/發放/設定 ②綠色列會顯示待套用 ③按右邊「套用修改」，即時生效並在面板顯示成功，留在選單可繼續加。";
box.insertBefore(guide,box.children[1]||null);box.insertBefore(bar,guide.nextSibling);
try{const applied=sessionStorage.getItem("ro-survivors.gm-applied");if(applied){const ok=document.createElement("div");ok.style.cssText="background:#052e16;border:1px solid #22c55e;border-radius:8px;padding:8px;margin:8px 0";ok.textContent="✅ 已套用成功："+applied;sessionStorage.removeItem("ro-survivors.gm-applied");box.insertBefore(ok,guide);}}catch{}
const applyBtn=[...box.querySelectorAll("button")].find(x=>x!==btn&&(x.textContent.includes("套用並重新載入")||x.textContent.includes("套用（自動備份")||x.textContent.includes("套用（即時生效）")||x.textContent.includes("套用（即時生效）")));
if(applyBtn&&!applyBtn.dataset.gmHook){applyBtn.dataset.gmHook="1";applyBtn.addEventListener("click",()=>{const p=box.querySelector("#gmPendingBox")||[...box.querySelectorAll("div")].find(d=>!d.closest("#gmApplyBar")&&d.textContent.startsWith("待套用"));try{if(p){const s=p.textContent;sessionStorage.setItem("ro-survivors.gm-applied",s.replace(/^待套用：?/,""));const m=s.match(/稱號 → 【([^】]*)】/);if(m)localStorage.setItem("ro-survivors.gm-title.v1",m[1]);if(s.includes("清除稱號"))localStorage.removeItem("ro-survivors.gm-title.v1");}}catch{}},true);}
gmSyncBar(box);
}
setInterval(gmSimplifyUi,800);gmSimplifyUi();
