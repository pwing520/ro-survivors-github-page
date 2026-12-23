# RO shadow 自架 Supabase（Windows，空資料測試）

> 原則：不刪舊、不切換正式、不花錢。正式站繼續用 Supabase Cloud；本文件只在家裡電腦建 shadow 測試環境，空資料＋測試帳號，不匯入正式使用者/存檔。
> 盤點日期：2026-12-23。官方文件：https://supabase.com/docs/guides/self-hosting/docker （2026-12-21 更新）

## 第 1 段：正式現況盤點（證據）

- 專案：`ro-survivors`（ref `mshogfwcrnyomtxisxhu`），東京 `ap-northeast-1`，免費方案 / Nano，狀態健康；無備份、無 migration 紀錄、未連接 GitHub。
- public 表（7 張，全部啟用 RLS、共 12 條政策，Realtime 全停用）：
  - `saves` 3 筆（約 2536 KB）、`leaderboard` 3 筆、`daily_claims` 3 筆
  - `grants`、`grant_claims`、`transactions`、`saves_backup_20261218` 皆 0 筆（備份表無 RLS 政策）
- public 函數（4 個）：`admin_list_players`、`claim_daily`、`rls_auto_enable`、`trades_guard`；觸發器 `trades_guard_trigger` 在 `transactions`（INSERT/UPDATE 前，啟用中）。
- Auth：3 位 Email 使用者（2026-12-23 仍有登入）；僅 Email provider 啟用、允許註冊、未強制確認信箱、匿名登入關閉。
- Storage：無 bucket。Edge Functions：無。
- 注意：repo `server/` 有約 25 份 SQL、`docs/cloud-save.md` 提及 `ro_cloud_saves`、friends 等，與正式表名不一致，多數疑未套用到正式專案。shadow 要重現正式 schema 時，必須以正式專案 schema dump 為準，不可把 repo SQL 全部直接跑一遍。

## 第 2 段：家裡 Windows 建 shadow（逐步）

需求（官方）：最低 4 GB RAM / 2 核心 / 40 GB SSD，建議 8 GB+ / 4 核心+ / 80 GB+。

### 步驟 0：安裝免費軟體
1. 安裝 Git for Windows：https://git-scm.com/download/win （含 Git Bash，後面跑 `sh` 腳本用）。
2. 安裝 Docker Desktop for Windows：https://www.docker.com/products/docker-desktop/ ，安裝時選 WSL 2 backend；裝完重開機，開啟 Docker Desktop 等它顯示 Running。
3. PowerShell 驗證（把輸出留著回報）：

```powershell
git --version
docker --version
docker compose version
docker info --format '{{.ServerVersion}}'
```

### 步驟 1：取得官方 docker-compose（不要自己手寫一份）
官方自架的 `docker-compose.yml` 與 `.env.example` 在 supabase/supabase repo 的 `docker/` 目錄，版本釘在 tag `self-hosted/v0.8.7`（依 2026-12-23 官方文件）。在本 repo 複製一份會很快過期，所以 shadow 直接用官方那份：

```powershell
mkdir C:\ro-shadow; cd C:\ro-shadow
git clone --depth 1 --branch self-hosted/v0.8.7 https://github.com/supabase/supabase
mkdir supabase-project
Copy-Item -Recurse -Force supabase\docker\* supabase-project\
Copy-Item -Recurse -Force supabase\docker\.[!.]* supabase-project\ -ErrorAction SilentlyContinue
cd supabase-project
Copy-Item .env.example .env
Set-Content .supabase-version 'ref=self-hosted/v0.8.7'
```

### 步驟 2：產生密鑰（絕不可用預設值啟動）
在 Git Bash（或 WSL）於 `C:\ro-shadow\supabase-project` 執行：

```bash
sh utils/generate-keys.sh --update-env
sh utils/add-new-auth-keys.sh --update-env
```

這會把隨機密碼/密鑰寫進 `.env`（舊檔留為 `.env.old`，確認後刪除）。`.env` 不要 commit、不要貼給任何人。

### 步驟 3：改 .env 的 URL 與 Studio 密碼（只綁本機測試）
用記事本/VS Code 開 `.env`，確認/改成：

```ini
SUPABASE_PUBLIC_URL=http://localhost:8000
API_EXTERNAL_URL=http://localhost:8000/auth/v1
SITE_URL=http://localhost:3000
DASHBOARD_USERNAME=supabase
DASHBOARD_PASSWORD=<自己設一組強密碼，至少含字母與數字>
```

shadow 階段不要開路由器 port forwarding、不要綁公開網域；只用 localhost。

### 步驟 4：拉映像並啟動

```powershell
docker compose pull
```

Git Bash：

```bash
sh run.sh start
```

（等同 `docker compose up -d --wait`。）檢查狀態：

```powershell
docker compose ps
```

全部服務應為 `Up ... (healthy)`。有服務起不來時：`sh tests/test-container-logs.sh`，或 `sh run.sh logs <服務名>`。Windows 若 API gateway 因 CRLF 換行失敗，把 `docker/` 檔案轉 LF 後重啟（官方文件有此提醒；全新 clone 應已是 LF）。

### 步驟 5：開啟 Studio 並建測試帳號
1. 瀏覽器開 http://localhost:8000 ，用步驟 3 的 `DASHBOARD_USERNAME/PASSWORD` 登入 Studio。
2. Authentication → Users → Add user，建一個測試帳號（例如 `shadow-test@example.com`，密碼自己設）。這是空資料測試，不匯入正式 3 位使用者。
3. 前端測試時，`supabaseUrl` 用 `http://localhost:8000`，公開金鑰用 `.env` 的 `SUPABASE_PUBLISHABLE_KEY`（`sh run.sh secrets` 可查看）；`SUPABASE_SECRET_KEY` 絕不可放進前端。正式站設定不要動。

### 步驟 6：停止 / 回滾

```bash
sh run.sh stop
```

只停容器、保留資料。`sh reset.sh` 會刪光 shadow 資料與 volume——除非確定要重建 shadow，否則不要跑；它不會影響正式 Cloud，但會刪掉本機測試資料。

## 測試清單（shadow 驗收，逐項打勾回報）

- [ ] `docker compose ps` 全部 healthy（貼輸出）
- [ ] http://localhost:8000 Studio 可登入
- [ ] 測試帳號可註冊/登入/登出（Auth → Users 看得到）
- [ ] REST 健康檢查：`curl http://localhost:8000/rest/v1/` 有回應（需帶 apikey header）
- [ ] Auth 健康檢查：`curl http://localhost:8000/auth/v1/health`
- [ ] 正式站仍正常（開正式遊戲登入一次，確認未受影響）
- [ ] `.env` 未被 commit、未外流；8000 port 未對外開放

## 下一段（尚未授權，先不要做）

1. 從正式專案匯出 schema-only dump，在 shadow 套用並比對 7 表 / 4 函數 / 12 政策 / 1 觸發器。
2. 用測試帳號跑遊戲流程（存檔、排行榜、claim_daily、admin_list_players）。
3. 評估正式切換需要：固定 IP/網域、HTTPS 反向代理、SMTP、備份排程、Auth 使用者與密碼雜湊遷移方式。切換正式前另行確認。
