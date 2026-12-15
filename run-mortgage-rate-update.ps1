$ErrorActionPreference = "Continue"
$root = "C:\Users\redtl\OneDrive\Documents\website"
$logPath = Join-Path $root "mortgage-rate-sync.log"
$ratePath = Join-Path $root "data\mortgage-rate.json"
$netlify = "C:\Users\redtl\AppData\Roaming\npm\netlify.cmd"
Set-Location $root

function Log($msg) { $msg | Out-File -FilePath $logPath -Append -Encoding utf8 }

$timestamp = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
Log "---- $timestamp ----"

# Only auto-deploy from a clean working tree, so half-finished edits never
# go live by accident. (Checked before the sync touches any files.)
# Local Claude Code settings (.claude/) never get deployed and are almost
# always modified, so they don't count as "dirty".
$dirtyBefore = git status --porcelain | Where-Object { $_ -notmatch '\s\.claude/' }
Log "Started (working tree $(if ($dirtyBefore) { 'has other changes' } else { 'clean' }))."
$oldRate = (Get-Content $ratePath -Raw | ConvertFrom-Json).rate

node update-mortgage-rate.js *>&1 | Out-File -FilePath $logPath -Append -Encoding utf8
if ($LASTEXITCODE -ne 0) { Log "Rate sync failed - nothing deployed."; exit 1 }

$newRate = (Get-Content $ratePath -Raw | ConvertFrom-Json).rate
if ($newRate -eq $oldRate) {
  # fetchedAt still changed; put the file back so the tree stays clean.
  git checkout -- data/mortgage-rate.json 2>&1 | Out-Null
  Log "Rate unchanged at $newRate% - no rebuild or deploy needed."
  exit 0
}

node build-listings.js *>&1 | Out-File -FilePath $logPath -Append -Encoding utf8
if ($LASTEXITCODE -ne 0) { Log "build-listings.js failed - nothing deployed."; exit 1 }

if ($dirtyBefore) {
  Log "Rate changed $oldRate% -> $newRate%, but the site folder had other uncommitted changes, so it was NOT deployed. Commit/deploy manually."
  exit 0
}

git add data/mortgage-rate.json listings index.html 2>&1 | Out-Null
git commit -q -m "Weekly mortgage rate sync: $oldRate% -> $newRate%" 2>&1 | Out-File -FilePath $logPath -Append -Encoding utf8
git push -q 2>&1 | Out-File -FilePath $logPath -Append -Encoding utf8

# Under Task Scheduler, calling netlify.cmd through a PowerShell pipe printed
# nothing and exited 0 without deploying (2026-11-10, 2026-12-11). So run the
# CLI's JS entry point with node.exe directly, send its output to files, pin
# the site id, and judge success by what the live site serves, not by the
# CLI's output. One retry if the first attempt doesn't take.
$deployLog = Join-Path $root "mortgage-rate-deploy.log"
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = "C:\Program Files\nodejs\node.exe" }
$cliJs = Join-Path (Split-Path $netlify) "node_modules\netlify-cli\bin\run.js"
$siteId = "2d4212b5-1ba2-4aa4-b30c-2bef2bb791e1"
$outFile = Join-Path $env:TEMP "redt-netlify-deploy.out.txt"
$errFile = Join-Path $env:TEMP "redt-netlify-deploy.err.txt"
$env:CI = "true"   # no prompts, spinners or update checks

function Test-LiveRate {
  for ($i = 0; $i -lt 6; $i++) {
    try {
      $live = Invoke-RestMethod "https://www.redthomes.com/data/mortgage-rate.json?nocache=$(Get-Random)" -Headers @{ "Cache-Control" = "no-cache" }
      if ([double]$live.rate -eq [double]$newRate) { return $true }
    } catch {}
    Start-Sleep -Seconds 10
  }
  return $false
}

"" | Out-File -FilePath $deployLog -Encoding utf8
$live = $false
for ($attempt = 1; $attempt -le 2 -and -not $live; $attempt++) {
  $p = Start-Process -FilePath $node -ArgumentList "`"$cliJs`"", "deploy", "--prod", "--dir", ".", "--site", $siteId, "--message", "`"Mortgage rate sync: $newRate%`"" `
    -WorkingDirectory $root -NoNewWindow -Wait -PassThru `
    -RedirectStandardOutput $outFile -RedirectStandardError $errFile
  "==== attempt $attempt, exit $($p.ExitCode), $(Get-Date -Format s) ====" | Out-File -FilePath $deployLog -Append -Encoding utf8
  Get-Content $outFile, $errFile -ErrorAction SilentlyContinue | Out-File -FilePath $deployLog -Append -Encoding utf8
  $live = Test-LiveRate
  if (-not $live) { Log "Deploy attempt $attempt (exit $($p.ExitCode)) - live site does not show $newRate% yet." }
}
if (-not $live) {
  Log "Netlify deploy FAILED - see mortgage-rate-deploy.log, then run 'netlify deploy --prod' manually."
  exit 1
}

Log "Deployed: live site now shows $newRate% (checked /data/mortgage-rate.json)."
