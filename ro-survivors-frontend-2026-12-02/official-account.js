// These endpoints are owned by the official game. A fork's config cannot
// choose the origin of the password form or where the official client sends it.
export const officialSite = "https://ro.philforge.com";
export const officialAPI = "https://api.mygo-mujica.com";

const directSites = new Set([officialSite, "https://unknown-ai-game.github.io", "https://irons163.github.io", "https://pwing520.github.io"]);

export function accountMode(url, origin, allowedOrigins, local) {
  if (url.origin === officialAPI && !local && !directSites.has(origin)) {
    return origin.startsWith("https://") ? "delegated" : null;
  }
  return local || allowedOrigins === undefined ||
    (Array.isArray(allowedOrigins) && allowedOrigins.includes(origin)) ? "direct" : null;
}

// Fixed queries shared by the game and the isolated official frame. The
// authenticated client supplies its own owner. Never forward a query builder,
// column list, URL, arbitrary headers or filters supplied by another site.
const metadata = "revision,updated_at";
export function accountQuery(client, owner, operation, value) {
  if (client.gameQuery) return client.gameQuery(operation, value);
  const profiles = "ro_player_profiles";
  switch (operation) {
    case "profile":
      // Old self-hosted profiles may not yet have a display_name column.
      return client.from(profiles).select().eq("owner_id", owner).maybeSingle();
    case "handle":
      if (typeof value === "string")
        return client.from(profiles).insert({handle:value}).select("handle").single();
      break;
    case "rename":
      if (typeof value === "string")
        return client.from(profiles).update({display_name:value}).eq("owner_id", owner).select("display_name").single();
      break;
    case "head":
    case "save":
      return client.from("ro_cloud_saves").select(operation === "save" ? metadata + ",save" : metadata)
        .eq("owner_id", owner).maybeSingle();
    case "warehouse":
    case "warehouseParts":
      if (typeof value === "string" && /^[a-f0-9]{64}$/.test(value)) {
        if (operation === "warehouseParts") {
          return client.from("ro_cloud_warehouse_parts").select("parts").eq("owner_id", owner).eq("digest", value).maybeSingle();
        }
        return client.from("ro_cloud_warehouses").select("items").eq("owner_id", owner).eq("digest", value).maybeSingle();
      }
      break;
    case "history":
      return client.from("ro_cloud_history").select(metadata).eq("owner_id", owner)
        .order("archived_at", {ascending:false}).limit(10);
    case "revision":
      if (typeof value === "string")
        return client.from("ro_cloud_history").select(metadata + ",save").eq("owner_id", owner)
          .eq("revision", value).maybeSingle();
      break;
    case "copies":
      if (typeof value === "string")
        return client.from("ro_cloud_history").select("revision").eq("owner_id", owner)
          .eq("save->>uploadId", value);
  }
  throw new Error("Unsupported account operation");
}
export const testAPI = "https://api.mygo-mujica.com";
export const testAPIParam = "mygo-mujica-test";
// Test-only switch: ?api=mygo-mujica-test selects the shadow API above.
// Any other value (including a URL) keeps the official API, so a link
// cannot point the password form at an arbitrary origin. The shadow
// publishable/anon key differs from production and must be filled into
// cloud-save-config.json testApi.publishableKey before testing; while it
// is empty this fails closed instead of silently using production.
export function applyAPISelection(config, search = globalThis.location?.search ?? "") {
  if (new URLSearchParams(search).get("api") !== testAPIParam) return config;
  const test = config?.testApi;
  if (test?.supabaseUrl !== testAPI || typeof test.publishableKey !== "string" || !test.publishableKey)
    throw new Error("Test API is not configured");
  return {...config, supabaseUrl: testAPI, publishableKey: test.publishableKey};
}
