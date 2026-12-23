# Shadow one-step smoke test: leaderboard / daily / trade / GM.
# Read-only except claim_daily (-SkipDailyClaim skips it).
# Run: powershell -ExecutionPolicy Bypass -File .\scripts\shadow-test-leaderboard-daily-trade-gm.ps1 -Email test@example.com
# GM separate account: add -GmEmail gm@example.com
# API key: -ApiKey, $env:SHADOW_API_KEY, $env:SUPABASE_PUBLISHABLE_KEY,
# or SUPABASE_PUBLISHABLE_KEY/ANON_KEY in D:\ro-shadow\supabase-project\.env
[CmdletBinding()]
param([string]$BaseUrl='http://localhost:8000',[string]$ApiKey,[string]$Email,[string]$GmEmail,[string]$EnvFile='D:\ro-shadow\supabase-project\.env',[switch]$SkipDailyClaim,[switch]$AllowRemote)
$ErrorActionPreference='Stop'; $BaseUrl=$BaseUrl.TrimEnd('/')
if(-not $AllowRemote -and $BaseUrl -notmatch '^https?://(localhost|127\.0\.0\.1)(:\d+)?$'){throw "Refusing non-local BaseUrl $BaseUrl (shadow only; -AllowRemote to override)"}
function Get-ApiKey{
if($ApiKey){return $ApiKey}; if($env:SHADOW_API_KEY){return $env:SHADOW_API_KEY}
if($env:SUPABASE_PUBLISHABLE_KEY){return $env:SUPABASE_PUBLISHABLE_KEY}
if(Test-Path -LiteralPath $EnvFile){foreach($line in Get-Content -LiteralPath $EnvFile){if($line -match '^\s*(SUPABASE_PUBLISHABLE_KEY|ANON_KEY)\s*=\s*"?([^"\s]+)"?\s*$'){return $Matches[2]}}}
throw "No API key: pass -ApiKey, set SHADOW_API_KEY, or check $EnvFile"}
$script:Key=Get-ApiKey
function Read-PasswordText([string]$Prompt){
$s=Read-Host $Prompt -AsSecureString; $p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
try{return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($p)}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p)}}
function Invoke-Api([string]$Method,[string]$Path,[string]$Token,$Body){
$h=@{apikey=$script:Key}; if($Token){$h.Authorization="Bearer $Token"}
$p=@{Method=$Method;Uri="$BaseUrl$Path";Headers=$h;TimeoutSec=20}
if($null -ne $Body){$p.ContentType='application/json';$p.Body=($Body|ConvertTo-Json -Compress -Depth 6)}
try{$resp=Invoke-WebRequest @p -UseBasicParsing;$d=$null
if($resp.Content){try{$d=$resp.Content|ConvertFrom-Json}catch{$d=$resp.Content}}
return [pscustomobject]@{Status=[int]$resp.StatusCode;Data=$d;Raw=$resp.Content}}
catch{$st=0;$raw=$_.Exception.Message
if($_.Exception.Response){$st=[int]$_.Exception.Response.StatusCode}
if($_.ErrorDetails -and $_.ErrorDetails.Message){$raw=$_.ErrorDetails.Message}
$d=$null;try{$d=$raw|ConvertFrom-Json}catch{}
return [pscustomobject]@{Status=$st;Data=$d;Raw=$raw}}}
function Login([string]$UserEmail,[string]$Label){
if(-not $UserEmail){$UserEmail=Read-Host "$Label email"}
$pw=Read-PasswordText "$Label password for $UserEmail"
$r=Invoke-Api POST '/auth/v1/token?grant_type=password' $null @{email=$UserEmail;password=$pw};$pw=$null
if($r.Status -ne 200 -or -not $r.Data.access_token){throw "Login failed ($Label, HTTP $($r.Status)): $($r.Raw)"}
Write-Host "[PASS] login $Label ($UserEmail)" -ForegroundColor Green
return [pscustomobject]@{Token=$r.Data.access_token;UserId=$r.Data.user.id;Email=$UserEmail}}
$results=@()
function Report([string]$Name,[string]$Verdict,[string]$Detail){
$script:results+=[pscustomobject]@{Test=$Name;Result=$Verdict;Detail=$Detail}
$c=@{PASS='Green';WARN='Yellow';FAIL='Red';SKIP='Gray'}[$Verdict]
Write-Host "[$Verdict] $Name - $Detail" -ForegroundColor $c}
function Count-Of($Data){if($null -eq $Data){return 0};return @($Data).Count}
$player=Login $Email 'player'
# 1 leaderboard: columns/order as standalone-leaderboard.js
$r=Invoke-Api GET '/rest/v1/leaderboard?select=name,job,title,level,job_level,power,updated_at&order=power.desc&limit=5' $player.Token
if($r.Status -eq 200){Report 'leaderboard' 'PASS' "HTTP 200, rows=$(Count-Of $r.Data)"}else{Report 'leaderboard' 'FAIL' "HTTP $($r.Status): $($r.Raw)"}
# 2 daily: claim_daily(p_job,p_gender) as standalone-daily.js; already-claimed still PASS
if($SkipDailyClaim){Report 'daily' 'SKIP' '-SkipDailyClaim given'}else{
$r=Invoke-Api POST '/rest/v1/rpc/claim_daily' $player.Token @{p_job=$null;p_gender=$null}
if($r.Status -eq 200){Report 'daily' 'PASS' "HTTP 200, body=$($r.Raw)"}else{Report 'daily' 'FAIL' "HTTP $($r.Status): $($r.Raw)"}}
# 3 trade: frontend reads 'trades'; prod inventory lists 'transactions'+trades_guard
$or=[uri]::EscapeDataString("(from_user.eq.$($player.UserId),to_user.eq.$($player.UserId))")
$r=Invoke-Api GET "/rest/v1/trades?select=id,from_user,to_user,from_name,status,offer_claimed_at,counter_claimed_at,expires_at,created_at&or=$or&order=created_at.desc&limit=5" $player.Token
if($r.Status -eq 200){Report 'trade' 'PASS' "trades HTTP 200, rows=$(Count-Of $r.Data)"}else{
$f=Invoke-Api GET '/rest/v1/transactions?select=*&limit=1' $player.Token
if($f.Status -eq 200){Report 'trade' 'WARN' "trades HTTP $($r.Status) but transactions HTTP 200: frontend/schema table-name mismatch"}
else{Report 'trade' 'FAIL' "trades HTTP $($r.Status): $($r.Raw) | transactions HTTP $($f.Status): $($f.Raw)"}}
# 4 GM: admin_list_players() no args, as standalone-gm.js
$gmToken=$player.Token
if($GmEmail -and $GmEmail -ne $player.Email){$gmToken=(Login $GmEmail 'GM').Token}
$r=Invoke-Api POST '/rest/v1/rpc/admin_list_players' $gmToken @{}
if($r.Status -eq 200){Report 'gm' 'PASS' "HTTP 200, players=$(Count-Of $r.Data)"}else{Report 'gm' 'FAIL' "HTTP $($r.Status): $($r.Raw) (not admin? re-run with -GmEmail)"}
Write-Host ''
$results|Format-Table -AutoSize|Out-String|Write-Host
if($results.Result -contains 'FAIL'){Write-Host 'OVERALL: FAIL' -ForegroundColor Red;exit 1}
if($results.Result -contains 'WARN'){Write-Host 'OVERALL: WARN (see above)' -ForegroundColor Yellow;exit 0}
Write-Host 'OVERALL: PASS' -ForegroundColor Green
