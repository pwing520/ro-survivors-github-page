# api.mygo-mujica.com 測試版（shadow）

狀態：只在分支 `test/api-mygo-mujica` 準備，`main`／正式版未切換。
shadow 目前回報 users 4、saves 3。

## 參數

- 預設（無參數）：正式 API `https://supabase.xaidating.com`，行為不變。
- 測試：網址加 `?api=mygo-mujica-test`，前端改用 `https://api.mygo-mujica.com`。
- 其他 `api` 值（包括任意 URL）一律忽略、仍走正式 API，避免連結把密碼表單導向任意 origin。
- 測試 origin 以 GitHub Pages 為準；`allowedOrigins` 已含 `unknown-ai-game.github.io`、`irons163.github.io` 與 `pwing520.github.io`。shadow 端仍需確認 CORS 與 Auth redirect 允許實際使用的 Pages origin。

## 還缺的 key（測試前必做）

shadow 的 anon key 在達令 `.env`，與正式版不同，本分支未取得、未寫入。
測試前把該 anon／publishable key 填入
`ro-survivors-frontend-2026-12-02/cloud-save-config.json` 的
`testApi.publishableKey`（目前為空字串）。
切勿填 service_role／secret key。

key 為空時 `?api=mygo-mujica-test` 會 fail-closed（帳號功能停用），
不會靜默改用正式 API，避免誤寫正式資料。

## 已改（僅此分支）

- `official-account.js`：`testAPI`／`testAPIParam`／`applyAPISelection()` 白名單參數。
- `cloud-save.js`：載入設定時套用參數選擇。
- `official-auth.js`：授權頁接受正式或測試 API，其餘拒絕。
- `authorize.html`：CSP `connect-src` 加入 `https://api.mygo-mujica.com` 與 `wss://api.mygo-mujica.com`。
- `cloud-save-config.json`：`testApi` 佔位（key 待填）與 Pages origin。

## 未切換／注意事項

- `standalone-town-config.json`（town）、official pairing／inbox 仍指向正式服務，未隨測試參數切換；測試時勿用這些功能驗證 shadow 資料。
- `serve_local.py` 本機 CSP 未改；本機測試需另行加入測試 API 網域。
- 合併到 `main` 前：先填 key、在 Pages origin 以 `?api=mygo-mujica-test` 驗證登入與存檔讀寫確實打到 shadow（users／saves 數量變化），並確認無參數時仍為正式 API。
