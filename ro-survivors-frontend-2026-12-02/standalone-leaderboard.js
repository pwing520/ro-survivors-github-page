// 排行榜 + 朋友上線通知（Supabase）。
// 排行榜：雲端登入後自動上傳自己最高等角色（等級/Job/戰力估算），公開讀取前 50 名。
// 上線通知：Supabase Realtime presence channel，朋友登入進遊戲時右下角 toast。
// leaderboard 表未建時只 console.error，不打擾玩家。SQL 見 docs/gm-grants.sql 追加段。
const accountKey = "ro-survivors.account.v1";
const charactersKey = "ro-survivors.characters.v1";
const readJSON = (key, fallback) => {
try { return JSON.parse(localStorage.getItem(key))?? fallback;} catch { return fallback;}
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

async function init() {
let config;
try { config = await (await fetch("./standalone-cloud-config.json")).json();} catch { return;}
if (!config?.enabled ||!config.supabaseUrl ||!config.publishableKey) return;
const { createClient} = await import("./vendor/supabase-client.js");
const client = createClient(config.supabaseUrl, config.publishableKey, {
auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true},
});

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
`${i + 1}. ${row.title? ``: ""}${row.name}（${row.job}）Lv${row.level} / Job Lv${row.job_level} · 戰力 ${row.power}`);
alert(lines.length? `排行榜（前 ${lines.length} 名）\n${lines.join("\n")}`: "排行榜還沒有人，雲端登入後會自動上傳。");
} catch (error) {
alert(`讀取排行榜失敗（leaderboard 表建好了嗎？）${error.message?? ""}`);
}
};
actions.append(button);
}

let uploadedFor = null;
async function upload(user) {
if (!user || uploadedFor === user.id) return;
const entry = myEntry(user);
if (!entry) return;
uploadedFor = user.id;
const { error} = await client.from("leaderboard").upsert(entry);
if (error) { uploadedFor = null; console.error("Leaderboard upload", error);}
}

// 朋友上線通知：presence channel，登入者 track 自己的角色名
let presenceChannel = null;
const seenOnline = new Set();
function joinPresence(user) {
if (!user || presenceChannel) return;
const entry = myEntry(user);
const myName = entry?.name?? user.email?.split("@")[0]?? "朋友";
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

const onUser = user => { if (user) { void upload(user); joinPresence(user);}};
window.addEventListener("ro-cloud-reconciled", async () => {
uploadedFor = null; // 雲端存檔下載後用最新角色再上傳一次
const { data} = await client.auth.getSession();
onUser(data.session?.user?? null);
});
client.auth.onAuthStateChange((_event, session) => onUser(session?.user?? null));
const { data} = await client.auth.getSession();
onUser(data.session?.user?? null);
}

init().catch(error => console.error("Leaderboard init", error));
