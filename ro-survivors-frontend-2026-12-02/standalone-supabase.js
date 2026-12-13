// 共用 Supabase client（單例）。
// 雲端存檔/GM/全服發放/排行榜/交易共用同一個 client，避免每個模組各建一個
// GoTrue client：多個 client 共用同一 auth storage key 會搶 navigator.locks、
// 各自跑 autoRefreshToken timer 與 detectSessionInUrl，登入後主執行緒卡頓、
// getSession 互相等待。config 也只 fetch 一次。
let clientPromise = null;

export function getSupabaseClient() {
  clientPromise ??= (async () => {
    let config;
    try {
      config = await (await fetch("./standalone-cloud-config.json")).json();
    } catch { return null; }
    if (!config?.enabled || !config.supabaseUrl || !config.publishableKey) return null;
    const { createClient } = await import("./vendor/supabase-client.js");
    return createClient(config.supabaseUrl, config.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  })();
  return clientPromise;
}
