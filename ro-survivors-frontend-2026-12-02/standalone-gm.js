// GM 面板（發放型）：改 Local Storage 存檔（account.v1 / characters.v1），
// 套用前自動備份本機存檔 JSON，套用後 reload；雲端存檔會自動同步上雲。
// 密碼保護只是避免朋友誤開，不是真正的安全機制（存檔本來就在本機）。
const GM_PASSWORD = "gm520"; // 之後要改密碼改這裡
const GM_ADMIN_EMAIL = "pwing5230@gmail.com"; // 只有這個 email 雲端登入才能開面板
// 共用單例 client（見 standalone-supabase.js）：以前每次檢查都新建一個
// GoTrue client 且不釋放，timer/listener 累積、auth lock 互相等待。
async function gmSupabaseClient() {
  const { getSupabaseClient } = await import("./standalone-supabase.js");
  return getSupabaseClient();
}
let cachedAdminEmail = null; // auth 事件更新，避免每次檢查都 getSession
async function isGmAdmin() {
  if (cachedAdminEmail !== null) return cachedAdminEmail === GM_ADMIN_EMAIL;
  try {
    const client = await gmSupabaseClient();
    if (!client) return false;
    const { data: { session } } = await client.auth.getSession();
    cachedAdminEmail = session?.user?.email?.toLowerCase() ?? "";
    return cachedAdminEmail === GM_ADMIN_EMAIL;
  } catch { return false; }
}
const accountKey = "ro-survivors.account.v1";
const charactersKey = "ro-survivors.characters.v1";
const progressKeys = new Set([
  charactersKey, accountKey,
  "ro-survivors.pets.v1", "ro-survivors.achievements.v1", "ro-survivors.cosmetics.v1",
]);
const characterKey = /^ro-survivors\.(?:run|stages-seen)\.v1\.[\w-]{1,40}$/;
const isProgressKey = key => progressKeys.has(key) || characterKey.test(key);

// 素材（礦石）id，來自 bundle 的精煉礦石表；後三個是其他素材 id（名稱未知，顯示 id）
const MATERIALS = [
  [1010, "Phracon（精煉 +1~+4）"],
  [1011, "Emveretarcon（精煉 +5~+7）"],
  [984, "神之金屬 Oridecon（武器 +8~+10）"],
  [985, "鋁 Elunium（防具 +8~+10）"],
  [7620, "濃縮神之金屬（鐵匠已不用）"],
  [7619, "濃縮鋁（鐵匠已不用）"],
  [22682, "素材 22682"],
  [6481, "素材 6481"],
  [11723, "素材 11723"],
];
// 已知卡片 id（standalone-content.js 的商店卡片）；其他卡片可用自訂 id 發
const CARDS = [4003, 4007, 4085, 4143, 4144];

const readJSON = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};

// GM 專屬稱號：遊戲本身沒有稱號/頭銜系統（achievements 只有點數、cosmetics 只有外觀），
// 稱號存 account.gmTitle（會隨雲端存檔同步），由本模組在角色選擇畫面與南門大廳顯示徽章。
let lastAccountRaw = null;
let lastTitle = "";
const gmTitle = () => {
  const raw = localStorage.getItem(accountKey);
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
  for (const key of Object.keys(localStorage)) {
    if (isProgressKey(key)) data[key] = readJSON(key, null);
  }
  data[charactersKey] ??= [];
  const save = { format: "ro-survivors-save", version: 1, exportedAt: new Date().toISOString(), data };
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ro-survivors-backup-${save.exportedAt.replace(/[:.]/g, "-")}.json`;
  link.hidden = true;
  document.body.appendChild(link);
  try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000); }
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
  input.min = "0";
  return input;
};
const amount = input => {
  const value = Math.floor(Number(input.value));
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
};

async function init() {
  watchTitleBadge();
  const actions = document.getElementById("save-transfer-actions");
  if (!actions) return;
  let gearIds = [];
  try { gearIds = (await import("./standalone-content.js")).STANDALONE_GEAR_IDS ?? []; } catch {}

  const gmButton = el("button", "GM");
  gmButton.className = "ro-btn small";
  gmButton.type = "button";
  gmButton.hidden = true; // 朋友看不到也開不了；管理員 email 登入才顯示
  actions.append(gmButton);
  const refreshGmVisibility = async () => { gmButton.hidden = !(await isGmAdmin()); };
  void refreshGmVisibility();
  try {
    const client = await gmSupabaseClient();
    client?.auth.onAuthStateChange((_event, session) => {
      cachedAdminEmail = session?.user?.email?.toLowerCase() ?? "";
      gmButton.hidden = cachedAdminEmail !== GM_ADMIN_EMAIL;
    });
  } catch {}

  gmButton.onclick = async () => {
    if (!(await isGmAdmin())) { alert("GM 面板只有管理員能開（請用管理員 email 雲端登入）"); return; }
    if (sessionStorage.getItem("ro-gm-unlocked") !== "1") {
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
  const pendingBox = el("div", "尚未套用任何變更", "white-space:pre-wrap;color:#ffd479");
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
  materialCustom.placeholder = "自訂 id";
  row(materials, materialSelect, el("span", "×"), materialQty, actionButton("發放", () => {
    const qty = amount(materialQty); if (!qty) return;
    const id = materialSelect.value;
    addToMap(account.materials, id, qty);
    stage(`素材 ${id} +${qty}（→ ${account.materials[id]}）`);
  }));
  row(materials, el("span", "自訂素材 id"), materialCustom, actionButton("發放自訂", () => {
    const qty = amount(materialQty); const id = amount(materialCustom);
    if (!qty || !id) return;
    addToMap(account.materials, id, qty);
    stage(`素材 ${id} +${qty}（→ ${account.materials[id]}）`);
  }));
  row(materials, actionButton("一鍵：全部素材 +999、Kafra +100000", () => {
    for (const [id] of MATERIALS) addToMap(account.materials, id, 999);
    account.kafra += 100000;
    stage("全部素材 +999、Kafra +100000");
  }));

  // 卡片
  const cards = section("卡片");
  const cardSelect = el("select");
  for (const id of CARDS) {
    const option = el("option", `卡片 ${id}（目前 ${account.cards[id] ?? 0}）`);
    option.value = id;
    cardSelect.append(option);
  }
  const cardQty = numInput(1);
  const cardCustom = numInput("", 90);
  cardCustom.placeholder = "自訂 id";
  row(cards, cardSelect, el("span", "×"), cardQty, actionButton("發放", () => {
    const qty = amount(cardQty); if (!qty) return;
    const id = cardSelect.value;
    addToMap(account.cards, id, qty);
    stage(`卡片 ${id} +${qty}（→ ${account.cards[id]}）`);
  }));
  row(cards, el("span", "自訂卡片 id"), cardCustom, actionButton("發放自訂", () => {
    const qty = amount(cardQty); const id = amount(cardCustom);
    if (!qty || !id) return;
    addToMap(account.cards, id, qty);
    stage(`卡片 ${id} +${qty}（→ ${account.cards[id]}）`);
  }));

  // 裝備 / 道具
  const gear = section("裝備（進帳號倉庫）");
  const gearSelect = el("select");
  for (const id of gearIds) {
    const option = el("option", `裝備 ${id}`);
    option.value = id;
    gearSelect.append(option);
  }
  const gearCustom = numInput("", 90);
  gearCustom.placeholder = "自訂 id";
  const gearQuality = numInput(0, 60);
  const gearTier = numInput(1, 60);
  const giveGear = id => {
    if (!id) return;
    account.inventory.push({
      uid: `gm-${Date.now()}-${Math.floor(Math.random() * 1e9)}`,
      itemId: id,
      quality: Math.max(0, Math.floor(Number(gearQuality.value)) || 0),
      tier: Math.max(1, Math.floor(Number(gearTier.value)) || 1),
      affixes: [],
      cards: [],
      isNew: true,
    });
    stage(`裝備 ${id} ×1（quality ${gearQuality.value} / tier ${gearTier.value}）`);
  };
  row(gear, gearSelect, el("span", "quality"), gearQuality, el("span", "tier"), gearTier,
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
    const levelInput = numInput(99, 70);
    const jobLevelInput = numInput(50, 70);
    row(chars, charSelect);
    row(chars, el("span", "基本等級"), levelInput, el("span", "職業等級"), jobLevelInput,
      actionButton("設定", () => {
        const character = characters[Number(charSelect.value)];
        const level = amount(levelInput);
        const jobLevel = amount(jobLevelInput);
        if (!character || !level || !jobLevel) return;
        character.level = level;
        character.jobLevel = jobLevel;
        character.exp = 0;
        character.jobExp = 0;
        stage(`${character.name} 等級 → Lv${level} / Job Lv${jobLevel}（經驗歸零）`);
      }));
  }

  // GM 專屬稱號（顯示在角色選擇畫面與南門大廳；存 account.gmTitle，雲端存檔會同步）
  const titleSection = section("GM 專屬稱號");
  const titleInput = el("input", null, "width:160px");
  titleInput.value = account.gmTitle || "GM達令";
  titleInput.maxLength = 24;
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
  for (const id of CARDS) {
    const option = el("option", `卡片 ${id}`);
    option.value = id;
    grantCardSelect.append(option);
  }
  const grantCardQty = numInput(0);
  const grantGearSelect = el("select");
  for (const id of gearIds) { const o = el("option", `裝備 ${id}`); o.value = id; grantGearSelect.append(o); }
  const grantGearQty = numInput(0);
  const grantGearQuality = numInput(4, 60);
  const grantGearTier = numInput(1, 60);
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
      quality: Math.max(0, Math.floor(Number(grantGearQuality.value)) || 0),
      tier: Math.max(1, Math.floor(Number(grantGearTier.value)) || 1),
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
  const applyButton = actionButton("套用（自動備份後重新載入）", () => {
    if (!pending.length) { alert("還沒有任何變更"); return; }
    if (!confirm(`套用 ${pending.length} 項變更？會先自動下載備份存檔，然後重新載入遊戲。`)) return;
    backupLocal();
    localStorage.setItem(accountKey, JSON.stringify(account));
    localStorage.setItem(charactersKey, JSON.stringify(characters));
    location.reload();
  });
  applyButton.style.cssText = "background:#b8860b;color:#fff;font-weight:bold;padding:6px 14px";
  row(footer, applyButton, actionButton("關閉（不套用）", () => overlay.remove()));
  overlay.onclick = event => { if (event.target === overlay) overlay.remove(); };
  document.body.append(overlay);
}

init().catch(error => console.error("GM panel init", error));
// 轉蛋/扭蛋發放 + 面板搜尋（追加注入，不改既有分區與套用流程；面板僅管理員可開）：
// 白蛇扭蛋球 25764、節慶扭蛋球 25761（account.materials 道具，id 來自遊戲素材表）。
const GACHA_BALLS = [[25764, "白蛇扭蛋球（白素貞）"], [25761, "節慶扭蛋球"]];
function gachaSelect() {
  const select = el("select");
  for (const [id, name] of GACHA_BALLS) {
    const option = el("option", `${name}（${id}）`);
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
function injectGmExtras(overlay) {
  if (!overlay || overlay.dataset.gmExtras) return;
  const box = overlay.firstElementChild;
  if (!box) return;
  overlay.dataset.gmExtras = "1";
  const sections = () => [...box.querySelectorAll(":scope > div")].filter((d) => d.firstElementChild?.tagName === "B");
  const gmSearch = el("input");
  gmSearch.type = "search";
  gmSearch.placeholder = "搜尋分區：白蛇、扭蛋、卡片、裝備、稱號…";
  gmSearch.style.cssText = "width:100%;padding:8px;border-radius:8px;border:1px solid #555;background:#1c1c22;color:#fff;margin-top:8px";
  gmSearch.addEventListener("input", () => {
    const q = gmSearch.value.trim();
    for (const s of sections()) s.style.display = !q || s.textContent.includes(q) ? "" : "none";
  });
  const first = sections()[0];
  if (first) box.insertBefore(gmSearch, first); else box.append(gmSearch);
  const wrap = el("div", null, "border-top:1px solid #333;padding-top:10px;margin-top:10px");
  wrap.append(el("b", "轉蛋/扭蛋"));
  const select = gachaSelect();
  const qty = numInput(10);
  wrap.append(gmExtraRow(el("span", "扭蛋球"), select, qty, gmExtraButton("發給自己", () => {
    const n = amount(qty);
    if (!n) return;
    if (!confirm(`發給自己 ${select.selectedOptions[0]?.textContent} ×${n}？會先自動備份並立即重新載入；面板待套用變更請先套用。`)) return;
    backupLocal();
    const account = readJSON(accountKey, {});
    account.materials ??= {};
    account.materials[select.value] = (account.materials[select.value] ?? 0) + n;
    localStorage.setItem(accountKey, JSON.stringify(account));
    location.reload();
  })));
  wrap.append(el("div", "全服發放請用下方「全服發放」區的轉蛋列。", "font-size:12px;opacity:.75;margin-top:4px"));
  const cardsSection = sections().find((s) => s.firstElementChild.textContent === "卡片");
  if (cardsSection) box.insertBefore(wrap, cardsSection); else box.append(wrap);
  const grants = sections().find((s) => s.firstElementChild.textContent.startsWith("全服發放"));
  if (grants) {
    const grantGachaSelect = gachaSelect();
    const grantGachaQty = numInput(0);
    const grantStatus = el("div", "", "font-size:12px;opacity:.85");
    grants.append(gmExtraRow(el("span", "轉蛋/扭蛋（全服）"), grantGachaSelect, grantGachaQty, gmExtraButton("全服發放轉蛋", async () => {
      const n = amount(grantGachaQty);
      if (!n) { grantStatus.textContent = "數量要大於 0"; return; }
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
    grants.append(grantStatus);
  }
}
new MutationObserver(() => injectGmExtras(document.getElementById("gm-panel"))).observe(document.body, { childList: true });
