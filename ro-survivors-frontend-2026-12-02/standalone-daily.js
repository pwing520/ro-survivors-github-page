// 每日登入獎勵：雲端登入後每天（台灣日期）領一次，連續登入 7 天循環。
// 權威在伺服器：claim_daily() RPC 計算台灣日期/連續天數/獎勵並寫入
// daily_claims（主鍵 user_id+claim_date 防重領/跨裝置重領），前端只套用
// RPC 回傳的 reward。獎勵表須與 docs/daily-login.sql 內的定義一致（顯示用）。
const accountKey = "ro-survivors.account.v1";

// 7 天循環獎勵（顯示用；實際發放以伺服器 RPC 為準）
export const DAILY_REWARDS = [
  { kafra: 5000, dust: 100, materials: { 1010: 10 } },
  { kafra: 8000, dust: 150, materials: { 1011: 10 } },
  { kafra: 12000, dust: 200, materials: { 984: 5, 985: 5 } },
  { kafra: 15000, dust: 300, materials: { 1010: 20, 1011: 20 } },
  { kafra: 20000, dust: 400, materials: { 984: 10, 985: 10 } },
  { kafra: 30000, dust: 600, materials: { 984: 15, 985: 15 } },
  { kafra: 50000, dust: 1000, materials: { 984: 20, 985: 20 } },
];
const MATERIAL_NAMES = {
  1010: "Phracon", 1011: "Emveretarcon", 984: "神之金屬", 985: "鋁",
};

// 台灣日期 YYYY-MM-DD（en-CA 格式即 ISO 順序）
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
// 由領取紀錄（{claim_date, streak} 陣列）推算今天狀態：
// 已領 → {claimedToday:true, streak:今日連續天數}
// 未領 → streak 為「今天領會是第幾天」（昨天有領就延續，否則從 1 開始）
export function dailyStatus(claims, today) {
  const byDate = new Map((claims ?? []).map(c => [c.claim_date, c.streak]));
  if (byDate.has(today)) return { claimedToday: true, streak: byDate.get(today) };
  const yesterdayStreak = byDate.get(shiftDate(today, -1));
  return { claimedToday: false, streak: yesterdayStreak ? yesterdayStreak + 1 : 1 };
}
export const rewardForStreak = streak => DAILY_REWARDS[(streak - 1) % 7];
export function rewardText(reward) {
  const parts = [];
  if (reward?.kafra) parts.push(`Kafra +${reward.kafra.toLocaleString()}`);
  if (reward?.dust) parts.push(`Dust +${reward.dust.toLocaleString()}`);
  for (const [id, qty] of Object.entries(reward?.materials ?? {})) {
    parts.push(`${MATERIAL_NAMES[id] ?? `素材 ${id}`} ×${qty}`);
  }
  return parts.join("、");
}

const readAccount = () => {
  try { return JSON.parse(localStorage.getItem(accountKey)) ?? {}; } catch { return {}; }
};
const isQty = value => Number.isSafeInteger(value) && value > 0 && value <= 1e9;
export function applyReward(account, reward) {
  account.kafra ??= 0;
  account.dust ??= 0;
  account.materials ??= {};
  if (isQty(reward?.kafra)) account.kafra += reward.kafra;
  if (isQty(reward?.dust)) account.dust += reward.dust;
  for (const [id, qty] of Object.entries(reward?.materials ?? {})) {
    if (!/^[\w.-]{1,40}$/.test(id) || id === "__proto__" || !isQty(qty)) continue;
    account.materials[id] = (account.materials[id] ?? 0) + qty;
  }
  return account;
}

async function init() {
  const { getSupabaseClient } = await import("./standalone-supabase.js");
  const client = await getSupabaseClient();
  if (!client) return;

  let checking = false;
  let checkedUserId = null;
  let currentUser = null;

  function showPopup(status, onClaim) {
    document.getElementById("daily-login-popup")?.remove();
    const cycleDay = (status.streak - 1) % 7; // 0-based，今天（或已領的今天）在循環中的位置
    const cells = DAILY_REWARDS.map((reward, i) => {
      const state = status.claimedToday
        ? (i < cycleDay ? "done" : i === cycleDay ? "today-done" : "")
        : (i < cycleDay ? "done" : i === cycleDay ? "today" : "");
      const mark = state === "done" || state === "today-done" ? "✓" : `第 ${i + 1} 天`;
      return `<div class="daily-cell ${state}"><div class="daily-day">${mark}</div>` +
        `<div class="daily-reward">${rewardText(reward).replaceAll("、", "<br>")}</div></div>`;
    }).join("");
    const overlay = document.createElement("div");
    overlay.id = "daily-login-popup";
    overlay.innerHTML = `
      <style>
        #daily-login-popup{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(20,16,40,.55)}
        #daily-login-popup .daily-box{background:#fff8ec;border:3px solid #d9a441;border-radius:16px;padding:20px;max-width:min(92vw,560px);box-shadow:0 12px 40px rgba(0,0,0,.35);font-family:inherit;text-align:center}
        #daily-login-popup h2{margin:0 0 4px;color:#7a4a12;font-size:22px}
        #daily-login-popup .daily-sub{margin:0 0 14px;color:#8a6a3a;font-size:13px}
        #daily-login-popup .daily-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-bottom:16px}
        #daily-login-popup .daily-cell{background:#fff;border:2px solid #e8d5ae;border-radius:10px;padding:8px 2px;font-size:11px;color:#6b5322}
        #daily-login-popup .daily-cell.done{opacity:.45}
        #daily-login-popup .daily-cell.today{border-color:#e07b2a;background:#fff1d6;box-shadow:0 0 0 2px #ffd28a}
        #daily-login-popup .daily-cell.today-done{border-color:#7ab648;background:#eef7e2}
        #daily-login-popup .daily-day{font-weight:800;margin-bottom:4px}
        #daily-login-popup button{background:#e07b2a;color:#fff;border:0;border-radius:999px;padding:10px 28px;font-size:16px;font-weight:800;cursor:pointer}
        #daily-login-popup button:disabled{background:#c9b896;cursor:default}
        #daily-login-popup .daily-close{display:block;margin:10px auto 0;background:none;color:#8a6a3a;font-size:13px;padding:2px}
        @media (max-width:560px){#daily-login-popup .daily-grid{grid-template-columns:repeat(4,1fr)}}
      </style>
      <div class="daily-box">
        <h2>🎁 每日登入獎勵</h2>
        <p class="daily-sub">連續登入第 ${status.streak} 天（7 天循環）</p>
        <div class="daily-grid">${cells}</div>
        <button id="daily-claim-btn" ${status.claimedToday ? "disabled" : ""}>
          ${status.claimedToday ? "今天已領取 ✓" : "領取今日獎勵"}</button>
        <button class="daily-close" id="daily-close-btn">關閉</button>
      </div>`;
    document.body.appendChild(overlay);
    overlay.querySelector("#daily-close-btn").onclick = () => overlay.remove();
    overlay.addEventListener("click", event => { if (event.target === overlay) overlay.remove(); });
    const claimButton = overlay.querySelector("#daily-claim-btn");
    if (!status.claimedToday) claimButton.onclick = () => void onClaim(claimButton, overlay);
  }

  async function checkDaily(user) {
    if (!user || checking || checkedUserId === user.id) return;
    checking = true;
    try {
      const today = taipeiDate();
      const { data: claims, error } = await client.from("daily_claims")
        .select("claim_date, streak").eq("user_id", user.id)
        .gte("claim_date", shiftDate(today, -8))
        .order("claim_date", { ascending: false }).limit(9);
      if (error) throw error;
      checkedUserId = user.id;
      const status = dailyStatus(claims, today);
      if (status.claimedToday) return; // 今天領過就不打擾
      showPopup(status, async (button, overlay) => {
        button.disabled = true;
        button.textContent = "領取中…";
        try {
          // 伺服器權威：日期/連續天數/獎勵都在 RPC 內決定，主鍵擋重領
          const { data, error: rpcError } = await client.rpc("claim_daily");
          if (rpcError) throw rpcError;
          const result = Array.isArray(data) ? data[0] : data;
          if (!result?.reward) throw new Error("claim_daily 無回傳");
          if (result.already_claimed) {
            button.textContent = "今天已領取 ✓";
            return;
          }
          const account = applyReward(readAccount(), result.reward);
          account.claimedDaily = [...new Set([...(account.claimedDaily ?? []), result.claim_date])].slice(-30);
          localStorage.setItem(accountKey, JSON.stringify(account));
          overlay.remove();
          alert(`每日登入獎勵（連續第 ${result.streak} 天）：\n${rewardText(result.reward)}\n按確定後重新載入遊戲。`);
          location.reload();
        } catch (claimError) {
          console.error("Daily claim", claimError);
          button.disabled = false;
          button.textContent = "領取失敗，點我重試";
        }
      });
    } catch (error) {
      // daily_claims 表還沒建等情況不打擾玩家
      console.error("Daily check", error);
    } finally { checking = false; }
  }

  // 與 grants 相同：等雲端存檔 reconcile 完成再查，避免下載覆蓋剛領的獎勵
  let fallbackTimer = 0;
  const schedule = user => {
    clearTimeout(fallbackTimer);
    fallbackTimer = setTimeout(() => void checkDaily(user), 3000);
  };
  window.addEventListener("ro-cloud-reconciled", () => {
    clearTimeout(fallbackTimer);
    void checkDaily(currentUser);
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
