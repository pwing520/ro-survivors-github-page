// 雲端存檔：Supabase Auth（Email magic link）+ saves 表（每人一列，RLS 保護）
// 存檔格式沿用 save-transfer.js：{format:"ro-survivors-save", version:1, exportedAt, data}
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

function hashSave(save) {
  const text = JSON.stringify(save.data);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) >>> 0;
  return String(hash);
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
  const actions = document.getElementById("save-transfer-actions");
  if (!actions) return;
  let config;
  try {
    config = await (await fetch("./standalone-cloud-config.json")).json();
  } catch { return; }
  if (!config?.enabled || !config.supabaseUrl || !config.publishableKey) return;

  const { createClient } = await import("./vendor/supabase-client.js");
  const client = createClient(config.supabaseUrl, config.publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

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
  actions.append(loginButton, uploadButton, downloadButton, logoutButton, status);

  let user = null;
  let busy = false;
  const setStatus = text => { status.textContent = text; };
  const render = () => {
    loginButton.hidden = !!user;
    uploadButton.hidden = downloadButton.hidden = logoutButton.hidden = !user;
    if (user) setStatus(`雲端：${user.email ?? ""}`);
    else setStatus("");
  };

  async function fetchCloud() {
    const { data, error } = await client.from("saves")
      .select("data, updated_at").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function upload(manual) {
    if (!user || busy) return;
    busy = true;
    try {
      const save = makeSave(readProgress());
      const hash = hashSave(save);
      if (!manual && readMeta().hash === hash) return;
      const updatedAt = new Date().toISOString();
      const { error } = await client.from("saves")
        .upsert({ user_id: user.id, data: save, updated_at: updatedAt });
      if (error) throw error;
      writeMeta({ hash, cloudUpdatedAt: updatedAt });
      setStatus(`雲端已上傳 ${new Date().toLocaleTimeString()}`);
    } catch (error) {
      console.error("Cloud upload", error);
      if (manual) setStatus("雲端上傳失敗");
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
      writeMeta({ hash: hashSave(cloud.data), cloudUpdatedAt: cloud.updated_at });
      location.reload();
    } catch (error) {
      console.error("Cloud download", error);
      setStatus("雲端下載失敗");
    } finally { busy = false; }
  }

  async function reconcile() {
    if (!user) return;
    try {
      const cloud = await fetchCloud();
      const localSave = makeSave(readProgress());
      const localHash = hashSave(localSave);
      const meta = readMeta();
      if (!cloud) { await upload(true); return; }
      const cloudHash = hashSave(cloud.data);
      if (cloudHash === localHash) {
        writeMeta({ hash: localHash, cloudUpdatedAt: cloud.updated_at });
        return;
      }
      const localChanged = meta.hash !== undefined && meta.hash !== localHash;
      const cloudChanged = meta.cloudUpdatedAt !== undefined && meta.cloudUpdatedAt !== cloud.updated_at;
      if (localChanged && !cloudChanged) { await upload(true); return; }
      if (cloudChanged && !localChanged) {
        backupLocal();
        applySave(cloud.data);
        writeMeta({ hash: cloudHash, cloudUpdatedAt: cloud.updated_at });
        location.reload();
        return;
      }
      // 兩邊都有變更（或第一次登入且兩邊不同）：讓玩家選
      const useCloud = confirm(
        `雲端存檔（${new Date(cloud.updated_at).toLocaleString()}）與本機存檔不同。\n` +
        "按「確定」用雲端存檔（會先自動備份本機），按「取消」保留本機並上傳覆蓋雲端。");
      if (useCloud) {
        backupLocal();
        applySave(cloud.data);
        writeMeta({ hash: cloudHash, cloudUpdatedAt: cloud.updated_at });
        location.reload();
      } else {
        await upload(true);
      }
    } catch (error) {
      console.error("Cloud reconcile", error);
      setStatus("雲端同步失敗");
    } finally {
      // 通知全服發放模組（standalone-grants.js）可以領取了
      window.dispatchEvent(new CustomEvent("ro-cloud-reconciled"));
    }
  }

  loginButton.onclick = async () => {
    const email = prompt("輸入 Email，登入連結會寄到信箱：");
    if (!email) return;
    const { error } = await client.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: location.origin + location.pathname },
    });
    setStatus(error ? "登入信寄送失敗" : "登入連結已寄出，請去信箱點連結");
  };
  uploadButton.onclick = () => upload(true);
  downloadButton.onclick = download;
  logoutButton.onclick = async () => { await client.auth.signOut(); };

  client.auth.onAuthStateChange((_event, session) => {
    const wasUser = user;
    user = session?.user ?? null;
    render();
    if (user && !wasUser) void reconcile();
  });
  const { data } = await client.auth.getSession();
  user = data.session?.user ?? null;
  render();
  if (user) void reconcile();

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") void upload(false);
  });
  setInterval(() => void upload(false), 60_000);
}

init().catch(error => console.error("Cloud save init", error));
