// 雲端存檔：Supabase Auth（Email+密碼為主，magic link 備用）+ saves 表（每人一列，RLS 保護）
// 密碼登入/註冊不寄信，避免免費版 email rate limit（每小時 2 封）；
// 後台需關閉 Confirm email，註冊後即登入。舊魔法連結使用者登入後可按「設定密碼」。
// 存檔格式沿用 save-transfer.js：{format:"ro-survivors-save", version:1, exportedAt, data}
//
// 防改（只吃雲端）：上傳前以雲端舊存檔為基準驗證本機增量。增量門檻 =
// 基礎額度 + 每小時額度 × 距雲端上次更新的小時數（經驗/金錢三倍已計入，
// 門檻刻意寬鬆，正常遊玩不會誤判）。異常暴增（改 localStorage）→ 不上傳，
// 本機還原成雲端版本並 reload；被還原的本機存檔留一份在 quarantine key 供查。
// 全服發放（grants）領取造成的增量向伺服器查 grant_claims 後豁免該額度；
// 管理員 email 豁免全部驗證（GM 面板發放靠這個正常同步）。
// 注意：這是前端驗證，擋得住改存檔數值；懂 JS 的人可繞過本模組直接寫
// Supabase，要真正強制需在 saves 表加 DB trigger 驗證（之後可再做）。
const ADMIN_EMAIL = "pwing5230@gmail.com";
const quarantineKey = "ro-survivors.cloud.quarantine.v1";
const restoredMessageKey = "ro-cloud-restored-message";

// 增量門檻：[基礎額度, 每小時額度]；絕對上限另見 validateSave
const GAIN_LIMITS = {
  kafra: [20_000, 300_000],
  // Dust 可由一次賣/分解大量裝備取得，基礎額度需涵蓋整批出售，避免正常賣裝被還原。
  dust: [200_000, 500_000],
  zeny: [100_000, 3_000_000],
  materials: [999, 9_999],
  cards: [99, 999],
  jewels: [99, 999],
  inventory: [500, 2000],
  // 等級/職業等級不再防改（多裝置多角色：另一裝置新練角色上傳時不可被還原消失），故不設 level/jobLevel 門檻。
};
// 第一次上傳（雲端還沒有基準）時的絕對上限
const FIRST_UPLOAD_CAPS = {
  kafra: 5_000_000, dust: 1_000_000, zeny: 100_000_000,
  materials: 99_999, cards: 999, jewels: 999, inventory: 10_000,
};
// 等級/職業等級/經驗不再設絕對上限防改（多裝置多角色，見上方 GAIN_LIMITS 註解）。

const isValidAmount = value =>
  value === undefined || (typeof value === "number" && Number.isFinite(value) && value >= 0);
const amountOf = value => (typeof value === "number" && Number.isFinite(value) ? value : 0);
const accountOf = save => save?.data?.["ro-survivors.account.v1"] ?? {};
const charactersOf = save => {
  const list = save?.data?.[charactersKey];
  return Array.isArray(list) ? list : [];
};
// zeny 可能出現在 account / 角色 / 單局 run 存檔，全部收集來比
function zenyPaths(save) {
  const paths = new Map();
  const account = accountOf(save);
  if (account.zeny !== undefined) paths.set("account.zeny", account.zeny);
  for (const character of charactersOf(save)) {
    if (character?.zeny !== undefined) {
      paths.set(`character:${character.id ?? character.name}.zeny`, character.zeny);
    }
  }
  for (const [key, value] of Object.entries(save?.data ?? {})) {
    if (/^ro-survivors\.run\.v1\./.test(key) && value?.zeny !== undefined) {
      paths.set(`${key}.zeny`, value.zeny);
    }
  }
  return paths;
}

// 回傳異常原因陣列（空陣列 = 通過）。cloud 為 null 表示第一次上傳，只驗絕對上限。
// allowance = 全服發放豁免額度 {kafra, dust, materials:{}, cards:{}, jewels:{}, gear}
function validateSave(local, cloud, elapsedHours, allowance = {}) {
  const reasons = [];
  const hours = Math.max(0, elapsedHours || 0);
  const gainLimit = (kind, extra = 0) =>
    GAIN_LIMITS[kind][0] + GAIN_LIMITS[kind][1] * hours + extra;
  const checkGain = (label, kind, localValue, cloudValue, extra = 0) => {
    if (!isValidAmount(localValue)) { reasons.push(`${label} 數值無效（${localValue}）`); return; }
    const gain = amountOf(localValue) - amountOf(cloudValue);
    if (cloud && gain > gainLimit(kind, extra)) {
      reasons.push(`${label} 暴增 ${gain}（雲端 ${amountOf(cloudValue)} → 本機 ${amountOf(localValue)}）`);
    }
    if (!cloud && amountOf(localValue) > FIRST_UPLOAD_CAPS[kind] + extra) {
      reasons.push(`${label} 超過首次上傳上限（${amountOf(localValue)}）`);
    }
  };

  const account = accountOf(local);
  const cloudAccount = cloud ? accountOf(cloud) : {};
  // Kafra 金錢不查暴增（賣裝備一次入帳可達十幾萬，賺錢快、誤判還原損失大）；
  // 只保留負數/NaN 等無效數值檢查。其他素材/裝備/卡片照常嚴查。
  if (!isValidAmount(account.kafra)) reasons.push(`Kafra 數值無效（${account.kafra}）`);
  checkGain("Dust", "dust", account.dust, cloudAccount.dust, allowance.dust ?? 0);
  for (const field of ["materials", "cards", "jewels"]) {
    const localMap = account[field] && typeof account[field] === "object" ? account[field] : {};
    const cloudMap = cloudAccount[field] && typeof cloudAccount[field] === "object" ? cloudAccount[field] : {};
    for (const [id, qty] of Object.entries(localMap)) {
      checkGain(`${field} ${id}`, field, qty, cloudMap[id], allowance[field]?.[id] ?? 0);
    }
  }
  const inventoryCount = Array.isArray(account.inventory) ? account.inventory.length : 0;
  const cloudInventoryCount = Array.isArray(cloudAccount.inventory) ? cloudAccount.inventory.length : 0;
  checkGain("裝備數量", "inventory", inventoryCount, cloudInventoryCount, allowance.gear ?? 0);

  // 等級/職業等級/經驗（level/jobLevel/exp/jobExp）不再防改：多裝置多角色時，
  // 另一裝置新練的角色（雲端尚無此角色）或等級暴增都不可觸發還原消失；
  // 新增角色本身也不計入任何總和驗證。角色 zeny 沿用下方既有門檻。
  const cloudZeny = cloud ? zenyPaths(cloud) : new Map();
  for (const [path, value] of zenyPaths(local)) {
    // 交易領到的 zeny 進 account.zeny，給予豁免額度（allowance.zeny）
    checkGain(path, "zeny", value, cloudZeny.get(path),
      path === "account.zeny" ? (allowance.zeny ?? 0) : 0);
  }
  return reasons;
}
const charactersKey = "ro-survivors.characters.v1";
const progressKeys = new Set([
  charactersKey,
  "ro-survivors.account.v1",
  "ro-survivors.pets.v1",
  "ro-survivors.achievements.v1",
  "ro-survivors.cosmetics.v1",
]);
const characterKey = /^ro-survivors\.(?:run|stages-seen)\.v1\.[\w-]{1,40}$/;
const isProgressKey = key => progressKeys.has(key) || characterKey.test(key);
const metaKey = "ro-survivors.cloud.v1";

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
  if (!missing.length) return null;
  const data = { ...local.data, [charactersKey]: [...localCharacters, ...missing] };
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

function readProgress() {
  const entries = new Map();
  for (const key of Object.keys(localStorage)) {
    if (isProgressKey(key)) entries.set(key, localStorage.getItem(key));
  }
  return entries;
}

function makeSave(entries) {
  const data = Object.fromEntries([...entries].map(([key, value]) => [key, JSON.parse(value)]));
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
  let text = "";
  for (const key of [...entries.keys()].sort()) text += `${key}\0${entries.get(key)}\0`;
  return hashText(text);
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
  const previous = readProgress();
  const next = new Map(Object.entries(save.data)
    .filter(([key]) => isProgressKey(key))
    .map(([key, value]) => [key, JSON.stringify(value)]));
  const changed = new Set([...previous.keys(), ...next.keys()]
    .filter(key => previous.get(key) !== next.get(key)));
  try {
    for (const key of changed) localStorage.removeItem(key);
    for (const key of changed) if (next.has(key)) localStorage.setItem(key, next.get(key));
  } catch (error) {
    for (const key of changed) localStorage.removeItem(key);
    for (const key of changed) if (previous.has(key)) localStorage.setItem(key, previous.get(key));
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
  const { getSupabaseClient } = await import("./standalone-supabase.js");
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

  let user = null;
  let busy = false;
  let lastRawHash = null; // 上次已同步的原始存檔 hash（自動上傳便宜比對用）
  let reconcilePromise = null;
  let reconciledUserId = null;
  const setStatus = text => { status.textContent = text; };
  const render = () => {
    loginButton.hidden = !!user;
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

  // 全服發放 + 交易領取豁免額度：查雲端上次更新之後領過的 grants 與
  // trades（完成後領對方物品、拒絕/取消/過期領回託管），合計 payload。
  // 領取記錄在伺服器（grant_claims / trades.claimed_at），玩家改不了；
  // 查不到就當 0（門檻本身寬鬆）。
  async function grantAllowance(sinceIso) {
    const allowance = { kafra: 0, dust: 0, zeny: 0, materials: {}, cards: {}, jewels: {}, gear: 0 };
    const addPayload = payload => {
      allowance.kafra += amountOf(payload?.kafra);
      allowance.dust += amountOf(payload?.dust);
      allowance.zeny += amountOf(payload?.zeny);
      for (const field of ["materials", "cards", "jewels"]) {
        for (const [id, qty] of Object.entries(payload?.[field] ?? {})) {
          allowance[field][id] = (allowance[field][id] ?? 0) + amountOf(qty);
        }
      }
      if (Array.isArray(payload?.gear)) {
        for (const entry of payload.gear) allowance.gear += Math.min(99, amountOf(entry?.qty));
      }
      if (Array.isArray(payload?.gearEntries)) {
        allowance.gear += Math.min(50, payload.gearEntries.length);
      }
    };
    try {
      const since = sinceIso
        ? new Date(new Date(sinceIso).getTime() - 2 * 60_000).toISOString()
        : "1970-01-01T00:00:00Z";
      const { data: claims, error } = await client.from("grant_claims")
        .select("grant_id").eq("user_id", user.id).gt("claimed_at", since);
      if (!error && claims?.length) {
        const { data: grants } = await client.from("grants")
          .select("payload").in("id", claims.map(claim => claim.grant_id));
        for (const { payload } of grants ?? []) addPayload(payload);
      }
      const { data: trades } = await client.from("trades")
        .select("from_user, to_user, status, offer, counter, offer_claimed_at, counter_claimed_at")
        .or(`from_user.eq.${user.id},to_user.eq.${user.id}`)
        .or(`offer_claimed_at.gt.${since},counter_claimed_at.gt.${since}`)
        .limit(100);
      const { data: dailyClaims } = await client.from("daily_claims")
        .select("reward").eq("user_id", user.id).gt("claimed_at", since).limit(31);
      for (const claim of dailyClaims ?? []) addPayload(claim.reward);
      for (const trade of trades ?? []) {
        if (trade.offer_claimed_at && trade.offer_claimed_at > since &&
            (trade.to_user === user.id ||
             (trade.from_user === user.id && trade.status !== "completed"))) {
          addPayload(trade.offer);
        }
        if (trade.from_user === user.id && trade.counter_claimed_at &&
            trade.counter_claimed_at > since) {
          addPayload(trade.counter);
        }
      }
      return allowance;
    } catch { return allowance; }
  }

  // knownCloud: reconcile 已抓好的雲端列（null = 雲端還沒有存檔）；undefined = 自己抓
  async function upload(manual, knownCloud) {
    if (!user || busy) return false;
    busy = true;
    try {
      const entries = readProgress();
      const rawHash = hashEntries(entries);
      if (!manual && rawHash === lastRawHash) return true; // 存檔沒變，連 parse 都跳過
      const save = makeSave(entries);
      const hash = hashSave(save);
      if (!manual && readMeta().hash === hash) { lastRawHash = rawHash; return true; }
      const isAdmin = user.email?.toLowerCase() === ADMIN_EMAIL;
    let saveToUpload = save;
    let preservedCharacters = 0;
      if (!isAdmin) {
        const cloud = knownCloud === undefined ? await fetchCloud() : knownCloud;
        // GM 清存檔標記：玩家在線時被清存檔，下一次自動/手動上傳就還原成空存檔，
        // 不讓本機舊存檔把清除覆蓋回去（meta 已對上這次清除就放行新進度）。
        if (cloud && accountOf(cloud.data).gmClearedAt &&
            normalizeTime(readMeta().cloudUpdatedAt) !== normalizeTime(cloud.updated_at)) {
          applySave(cloud.data);
          writeMeta({ hash: hashSave(cloud.data), cloudUpdatedAt: normalizeTime(cloud.updated_at) });
          sessionStorage.setItem(restoredMessageKey, "你的存檔已被管理員清除，已還原成空存檔。");
          location.reload();
          return false;
        }
        const elapsedHours = cloud
          ? (Date.now() - new Date(cloud.updated_at).getTime()) / 3_600_000 + 5 / 60
          : 0;
        const allowance = await grantAllowance(cloud?.updated_at);
        const reasons = validateSave(save, cloud?.data ?? null, elapsedHours, allowance);
        if (reasons.length) {
          console.warn("Cloud save rejected, restoring cloud version:", reasons);
          if (!cloud) {
            setStatus("存檔數值異常，未上傳雲端");
            if (manual) alert(`存檔數值異常，未上傳雲端：\n${reasons.join("\n")}`);
            return false;
          }
          // 只吃雲端：異常本機存檔留底後還原成雲端版本
          try { localStorage.setItem(quarantineKey, JSON.stringify(save)); } catch {}
          applySave(cloud.data);
          writeMeta({ hash: hashSave(cloud.data), cloudUpdatedAt: normalizeTime(cloud.updated_at) });
          sessionStorage.setItem(restoredMessageKey,
            `偵測到本機存檔數值異常，已還原成雲端存檔：\n${reasons.join("\n")}`);
          location.reload();
          return false;
        }
            // 多裝置：雲端自上次同步後被另一裝置更新，且有本機沒有的角色時，
      // 上傳前合併保留，避免舊裝置整包覆蓋讓新角色消失（驗證已先以本機存檔通過）。
      if (cloud && normalizeTime(readMeta().cloudUpdatedAt) !== normalizeTime(cloud.updated_at)) {
        const merged = mergeCloudOnlyCharacters(save, cloud);
        if (merged) { saveToUpload = merged.save; preservedCharacters = merged.added; }
      }
    }
    const updatedAt = new Date().toISOString();
      const { error } = await client.from("saves")
        .upsert({ user_id: user.id, data: saveToUpload, updated_at: updatedAt });
      if (error) throw error;
      writeMeta({ hash, cloudUpdatedAt: normalizeTime(updatedAt) });
      lastRawHash = rawHash;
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
      if (!confirm("下載雲端存檔會取代這個瀏覽器的存檔（會先自動備份）。確定嗎？")) return;
      backupLocal();
      applySave(cloud.data);
      writeMeta({ hash: hashSave(cloud.data), cloudUpdatedAt: normalizeTime(cloud.updated_at) });
      location.reload();
    } catch (error) {
      console.error("Cloud download", error);
      setStatus("雲端下載失敗");
    } finally { busy = false; }
  }

  // reconcile 防重複：INITIAL_SESSION 與 getSession 會同時觸發，
  // 同一使用者在同一頁面只跑一次；並行呼叫共用同一個 promise。
  function reconcile() {
    if (!user) return Promise.resolve();
    if (reconcilePromise) return reconcilePromise;
    if (reconciledUserId === user.id) return Promise.resolve();
    const userId = user.id;
    reconcilePromise = (async () => {
      try {
        if (await reconcileOnce()) reconciledUserId = userId;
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
          localStorage.setItem("ro-survivors.account.v1", JSON.stringify(account));
        }
      }
      const entries = readProgress();
      const localSave = makeSave(entries);
      const localHash = hashSave(localSave);
      const meta = readMeta();
      if (!cloud) { await upload(true, null); return true; }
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
      if (cloudAccount.gmClearedAt && normalizeTime(meta.cloudUpdatedAt) !== cloudUpdatedAt) {
        applySave(cloud.data);
        writeMeta({ hash: cloudHash, cloudUpdatedAt });
        sessionStorage.setItem(restoredMessageKey, "你的存檔已被管理員清除，已還原成空存檔。");
        location.reload();
        return true;
      }
      // 一邊是空存檔時自動讓有資料的一邊勝出，不跳確認、不還原迴圈
      if (isEmptySave(localSave) && !isEmptySave(cloud.data)) {
        applySave(cloud.data);
        writeMeta({ hash: cloudHash, cloudUpdatedAt });
        location.reload();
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
        if (!isEmptySave(localSave)) backupLocal();
        applySave(cloud.data);
        writeMeta({ hash: cloudHash, cloudUpdatedAt });
        location.reload();
        return true;
      }
      // 兩邊相對上次同步都沒變、卻彼此不同：上傳時合併保留另一裝置角色的結果
    // （本機 meta 記的是合併前 hash），直接套用雲端讓保留的角色在本機出現，不跳確認。
    if (!localChanged && !cloudChanged && meta.hash !== undefined && meta.cloudUpdatedAt !== undefined) {
      if (!isEmptySave(localSave)) backupLocal();
      applySave(cloud.data);
      writeMeta({ hash: cloudHash, cloudUpdatedAt });
      location.reload();
      return true;
    }
    // 兩邊都有變更（或第一次登入且兩邊不同）：讓玩家選；
      // 選本機也要通過防改驗證，異常一律還原雲端（只吃雲端）
      const useCloud = confirm(
        `雲端存檔（${new Date(cloud.updated_at).toLocaleString()}）與本機存檔不同。\n` +
        "按「確定」用雲端存檔（會先自動備份本機），按「取消」保留本機並上傳覆蓋雲端（另一裝置獨有角色會保留；數值異常會被還原成雲端）。");
      if (useCloud) {
        if (!isEmptySave(localSave)) backupLocal();
        applySave(cloud.data);
        writeMeta({ hash: cloudHash, cloudUpdatedAt });
        location.reload();
      } else {
        await upload(true, cloud);
      }
      return true;
    } catch (error) {
      console.error("Cloud reconcile", error);
      setStatus("雲端同步失敗");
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
  loginButton.onclick = openAuthPanel;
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
  logoutButton.onclick = async () => { await client.auth.signOut(); };

  client.auth.onAuthStateChange((event, session) => {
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
  }, 60_000);
}

init().catch(error => console.error("Cloud save init", error));

export { validateSave, hashSave, stableStringify, isEmptySave, mergeCloudOnlyCharacters };
