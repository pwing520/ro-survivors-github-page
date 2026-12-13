// 全服發放領取：GM 在 standalone-gm.js 面板發布 grants，雲端登入的玩家自動領一次。
// 防重複領取三層：grant_claims 表（user_id+grant_id 主鍵，伺服器端原子性）、
// account.claimedGrants（隨雲端存檔同步）、領取後 reload 前先寫入兩者。
// payload 格式：{kafra, dust, materials:{id:qty}, cards:{id:qty}, jewels:{id:qty},
//   gear:[{itemId,qty,quality,tier}], title:"稱號"}
const accountKey = "ro-survivors.account.v1";

const readAccount = () => {
  try { return JSON.parse(localStorage.getItem(accountKey)) ?? {}; } catch { return {}; }
};
const isQty = value => Number.isSafeInteger(value) && value > 0 && value <= 1e9;

function applyPayload(account, payload) {
  const summary = [];
  account.kafra ??= 0;
  account.dust ??= 0;
  account.materials ??= {};
  account.cards ??= {};
  account.jewels ??= {};
  if (isQty(payload?.kafra)) { account.kafra += payload.kafra; summary.push(`Kafra +${payload.kafra}`); }
  if (isQty(payload?.dust)) { account.dust += payload.dust; summary.push(`Dust +${payload.dust}`); }
  for (const [field, label] of [["materials", "素材"], ["cards", "卡片"], ["jewels", "寶石"]]) {
    const map = payload?.[field];
    if (!map || typeof map !== "object" || Array.isArray(map)) continue;
    for (const [id, qty] of Object.entries(map)) {
      if (!/^[\w.-]{1,40}$/.test(id) || id === "__proto__" || !isQty(qty)) continue;
      account[field][id] = (account[field][id] ?? 0) + qty;
      summary.push(`${label} ${id} +${qty}`);
    }
  }
  account.inventory ??= [];
  if (Array.isArray(payload?.gear)) {
    for (const entry of payload.gear.slice(0, 20)) {
      const itemId = Number(entry?.itemId);
      const qty = Math.min(99, Number(entry?.qty) || 0);
      if (!Number.isSafeInteger(itemId) || itemId <= 0 || qty <= 0) continue;
      for (let i = 0; i < qty; i++) {
        account.inventory.push({
          uid: `grant-${Date.now()}-${Math.floor(Math.random() * 1e9)}-${i}`,
          itemId,
          quality: Math.max(0, Math.min(5, Math.floor(Number(entry.quality)) || 0)),
          tier: Math.max(1, Math.min(3, Math.floor(Number(entry.tier)) || 1)),
          affixes: [], cards: [], isNew: true,
        });
      }
      summary.push(`裝備 ${itemId} ×${qty}`);
    }
  }
  if (typeof payload?.title === "string" && payload.title.trim()) {
    account.gmTitle = payload.title.trim().slice(0, 24);
    summary.push(`稱號【${account.gmTitle}】`);
  }
  return summary;
}

async function init() {
  let config;
  try {
    config = await (await fetch("./standalone-cloud-config.json")).json();
  } catch { return; }
  if (!config?.enabled || !config.supabaseUrl || !config.publishableKey) return;

  const { createClient } = await import("./vendor/supabase-client.js");
  // 與 standalone-cloud-save.js 相同的預設 auth storage key，共用登入 session
  const client = createClient(config.supabaseUrl, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  let checking = false;
  async function claimGrants(user) {
    if (!user || checking) return;
    checking = true;
    try {
      const now = new Date().toISOString();
      const { data: grants, error } = await client.from("grants")
        .select("id, title, payload, created_at")
        .eq("active", true)
        .or(`expires_at.is.null,expires_at.gt.${now}`)
        .order("created_at", { ascending: true });
      if (error) throw error;
      if (!grants?.length) return;
      const { data: claims, error: claimsError } = await client.from("grant_claims")
        .select("grant_id").eq("user_id", user.id);
      if (claimsError) throw claimsError;
      const claimed = new Set((claims ?? []).map(row => row.grant_id));
      const account = readAccount();
      for (const id of account.claimedGrants ?? []) claimed.add(id);
      const pending = grants.filter(grant => !claimed.has(grant.id));
      if (!pending.length) return;

      const received = [];
      for (const grant of pending) {
        // 先寫伺服器領取記錄（主鍵擋重複/跨裝置同時領），成功才套用
        const { error: insertError } = await client.from("grant_claims")
          .insert({ grant_id: grant.id, user_id: user.id });
        if (insertError) {
          if (insertError.code === "23505") continue; // 已領過
          throw insertError;
        }
        const summary = applyPayload(account, grant.payload);
        account.claimedGrants = [...new Set([...(account.claimedGrants ?? []), grant.id])];
        received.push(`${grant.title || "全服發放"}：${summary.join("、") || "（無內容）"}`);
      }
      if (!received.length) return;
      localStorage.setItem(accountKey, JSON.stringify(account));
      alert(`收到全服發放！\n${received.join("\n")}\n按確定後重新載入遊戲。`);
      location.reload();
    } catch (error) {
      // grants 表還沒建（42P01/PGRST205）等情況不打擾玩家
      console.error("Grants claim", error);
    } finally { checking = false; }
  }

  // 等雲端存檔 reconcile 完成再領，避免下載雲端存檔覆蓋剛領到的東西；
  // cloud-save 沒載入/沒登入時，登入事件後延遲 3 秒當備援。
  let fallbackTimer = 0;
  const schedule = user => {
    clearTimeout(fallbackTimer);
    fallbackTimer = setTimeout(() => void claimGrants(user), 3000);
  };
  window.addEventListener("ro-cloud-reconciled", async () => {
    clearTimeout(fallbackTimer);
    const { data } = await client.auth.getSession();
    void claimGrants(data.session?.user ?? null);
  });
  client.auth.onAuthStateChange((_event, session) => {
    if (session?.user) schedule(session.user);
  });
  const { data } = await client.auth.getSession();
  if (data.session?.user) schedule(data.session.user);
}

init().catch(error => console.error("Grants init", error));
