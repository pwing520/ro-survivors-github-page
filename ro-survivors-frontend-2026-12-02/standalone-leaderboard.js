// 排行榜 + 朋友上線通知（Supabase）。
// 排行榜：雲端登入後自動上傳自己最高等角色（等級/Job/戰力估算），公開讀取前 50 名。
// 上線通知：Supabase Realtime presence channel，朋友登入進遊戲時右下角 toast。
// leaderboard 表未建時只 console.error，不打擾玩家。SQL 見 docs/gm-grants.sql 追加段。
import { progressStorage } from "./save-storage.js?v=20261224cloud17";
const accountKey = "ro-survivors.account.v1";
const charactersKey = "ro-survivors.characters.v1";
const readJSON = (key, fallback) => {
try { return JSON.parse((key === accountKey || key === charactersKey ? progressStorage : localStorage).getItem(key))?? fallback;} catch { return fallback;}
};

function myEntry(user) {
const characters = readJSON(charactersKey, []);
if (!Array.isArray(characters) ||!characters.length) return null;
const best = [...characters].sort((a, b) =>
((b.level?? 1) * 1000 + (b.jobLevel?? 1)) - ((a.level?? 1) * 1000 + (a.jobLevel?? 1)))[0];
const account = readJSON(accountKey, {});
const level = Math.max(1, Math.floor(best.level) || 1);
const jobLevel = Math.max(1, Math.floor(best.jobLevel) || 1);
// 戰力估算：等級為主，Job、倉庫裝備數、卡片種類為輔（非遊戲內戰力，僅排行用）
const power = level * 1000 + jobLevel * 10
+ (Array.isArray(account.inventory)? account.inventory.length: 0) * 5
+ Object.keys(account.cards?? {}).length * 20;
return {
user_id: user.id,
name: String(best.name?? "無名").slice(0, 40),
job: String(best.job?? "").slice(0, 40),
title: typeof account.gmTitle === "string"? account.gmTitle.slice(0, 24): null,
level, job_level: jobLevel, power,
updated_at: new Date().toISOString(),
};
}

function toast(text) {
const node = document.createElement("div");
node.textContent = text;
node.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:99998;background:#1c1f2b;" +
"color:#ffe27a;border:1px solid #b8860b;border-radius:10px;padding:10px 14px;font-size:14px;" +
"box-shadow:0 4px 16px rgba(0,0,0,.5)";
document.body.append(node);
setTimeout(() => node.remove(), 6000);
}

function showPanel(text){document.getElementById('ro-leaderboard-panel')?.remove();const panel=document.createElement('div');panel.id='ro-leaderboard-panel';panel.style.cssText='position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center';const box=document.createElement('div');box.style.cssText='background:#17122b;color:#fff;border:2px solid #f5c542;border-radius:14px;padding:20px;max-width:min(92vw,560px);max-height:86vh;overflow:auto;white-space:pre-wrap;font:16px/1.6 sans-serif';box.textContent=text;const close=document.createElement('button');close.textContent='關閉';close.style.cssText='display:block;margin:14px auto 0;padding:8px 28px;font-size:16px;cursor:pointer';close.onclick=()=>panel.remove();panel.onclick=e=>{if(e.target===panel)panel.remove()};box.appendChild(close);panel.appendChild(box);document.body.appendChild(panel)} async function init() {
const { getSupabaseClient} = await import("./standalone-supabase.js");
const client = await getSupabaseClient();
if (!client) return;

// 排行榜按鈕（跟 GM/雲端按鈕同一區）
const actions = document.getElementById("save-transfer-actions");
if (actions) {
const button = document.createElement("button");
button.textContent = "排行榜";
button.className = "ro-btn small";
button.type = "button";
button.onclick = async () => {
try {
const { data, error} = await client.from("leaderboard")
.select("name, job, title, level, job_level, power, updated_at")
.order("power", { ascending: false}).limit(50);
if (error) throw error;
const lines = (data?? []).map((row, i) =>
`${i + 1}. ${row.title? `【${row.title}】`: ""}${row.name}（${row.job}）Lv${row.level} / Job Lv${row.job_level} · 戰力 ${row.power}`);
showPanel(lines.length? `排行榜（前 ${lines.length} 名）\n${lines.join("\n")}`: "排行榜還沒有人，雲端登入後會自動上傳。");
} catch (error) {
showPanel(`讀取排行榜失敗（leaderboard 表建好了嗎？）${error.message?? ""}`);
}
};
actions.append(button);
}

let lastUploadedSignature = null;
async function upload(user) {
if (!user) return;
const entry = myEntry(user);
if (!entry) return;
// 內容沒變不重複 upsert（reconciled/auth/getSession 會重複觸發 onUser）
const { updated_at, ...rest} = entry;
const signature = JSON.stringify(rest);
if (signature === lastUploadedSignature) return;
lastUploadedSignature = signature;
const { error} = await client.from("leaderboard").upsert(entry);
if (error) { lastUploadedSignature = null; console.error("Leaderboard upload", error);}
}

// 朋友上線通知：presence channel，登入者 track 自己的角色名
let presenceChannel = null;
let presenceName = null;
const seenOnline = new Set();
function displayName(user) {
// 沒角色時用 email 前綴當預設名，不報錯；有稱號就加【稱號】前綴，朋友上線通知看得到
const account = readJSON(accountKey, {});
const title = typeof account.gmTitle === "string" && account.gmTitle? account.gmTitle.slice(0, 24): null;
const entry = myEntry(user);
const name = entry?.name?? user.email?.split("@")[0]?? "朋友";
return title? `【${title}】${name}`: name;
}
function joinPresence(user) {
if (!user) return;
const myName = displayName(user);
if (presenceChannel) {
// 已加入：創角/改稱號後名字變了就更新 track，朋友看到新名字
if (myName !== presenceName) {
presenceName = myName;
void presenceChannel.track({ name: myName, at: Date.now()}).catch(() => {});
}
return;
}
presenceName = myName;
presenceChannel = client.channel("ro-presence", { config: { presence: { key: user.id}}});
presenceChannel
.on("presence", { event: "join"}, ({ key, newPresences}) => {
if (key === user.id || seenOnline.has(key)) return;
seenOnline.add(key);
const name = newPresences?.[0]?.name?? "朋友";
toast(`🟢 ${name} 上線了！去南門找他組隊吧`);
})
.on("presence", { event: "leave"}, ({ key}) => seenOnline.delete(key))
.subscribe(async status => {
if (status === "SUBSCRIBED") await presenceChannel.track({ name: myName, at: Date.now()});
});
}

let currentUser = null;
const onUser = user => {
currentUser = user;
if (user) { void upload(user); joinPresence(user);}
};
window.addEventListener("ro-cloud-reconciled", () => onUser(currentUser));
client.auth.onAuthStateChange((_event, session) => onUser(session?.user?? null));
const { data} = await client.auth.getSession();
if (!currentUser) onUser(data.session?.user?? null);
}

init().catch(error => console.error("Leaderboard init", error));
