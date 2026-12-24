// 共用 Supabase client（單例）。
// 統一 api.mygo-mujica.com：與 cloud-save.js（official 雲端存檔）共用
// 同一個 auth storageKey，登入一次兩邊都算登入，不再跳雲端登入窗。
// 舊 standalone-cloud-config 指向 *.supabase.co，session 互不相認：
// 畫面同時「已登入」又「未登入」，點雲端存檔又跳登入窗。
// autoRefreshToken/detectSessionInUrl 由 cloud-save.js 的 client 負責，
// 這裡關閉，避免兩個 GoTrue client 搶 navigator.locks。
const OFFICIAL_API = "https://api.mygo-mujica.com";
let clientPromise = null;

export function getSupabaseClient() {
  clientPromise ??= (async () => {
    let config;
    try {
      config = await (await fetch("./cloud-save-config.json", { cache: "no-store" })).json();
    } catch { return null; }
    if (config?.enabled === false || config?.supabaseUrl !== OFFICIAL_API || !config?.publishableKey) return null;
    const { createClient } = await import("./vendor/supabase-client.js");
    return createClient(config.supabaseUrl, config.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: `ro-survivors.cloud-auth.v1:${OFFICIAL_API}:${new URL(".", document.baseURI).pathname}`,
      },
    });
  })();
  return clientPromise;
}
