# =====================================================================
#  Joint Annotations - one-click deploy
# ---------------------------------------------------------------------
#  Commits your changes and pushes them to GitHub. GitHub Actions then
#  publishes the site automatically (about 1 minute).
#
#  SAFETY: before anything is committed, every staged change is scanned
#  for secrets (API keys, Apps Script URLs and every value in
#  js/secrets.js). If one is found, NOTHING is committed or pushed.
#
#  Usage (PowerShell, in this folder):
#     .\deploy.ps1                         # message "update website"
#     .\deploy.ps1 "changed vocabulary"    # custom commit message
#     .\deploy.ps1 -DryRun                 # run the checks only
#  Or just double-click deploy.cmd
# =====================================================================
param(
  [string]$Message = "update website",
  [switch]$DryRun
)

Set-Location -Path $PSScriptRoot

function Stop-Deploy([string]$msg) {
  Write-Host ""
  Write-Host "  X  $msg" -ForegroundColor Red
  Write-Host ""
  exit 1
}
function Write-Ok([string]$msg) { Write-Host "  OK $msg" -ForegroundColor Green }

Write-Host ""
Write-Host "Joint Annotations - deploy" -ForegroundColor Cyan
Write-Host "--------------------------"

if (-not (Test-Path ".git")) { Stop-Deploy "This folder is not a git repository." }

# 1. js/secrets.js must be ignored and never tracked
git check-ignore -q "js/secrets.js"
if ($LASTEXITCODE -ne 0) { Stop-Deploy "js/secrets.js is NOT in .gitignore. Add it before deploying." }
$tracked = git ls-files "js/secrets.js"
if ($tracked) { Stop-Deploy "js/secrets.js is tracked by git! Run:  git rm --cached js/secrets.js" }
Write-Ok "js/secrets.js is git-ignored"

# 2. Stage everything (respecting .gitignore)
git add -A
$staged = @(git diff --cached --name-only)
if ($staged.Count -eq 0) {
  Write-Ok "No changes to deploy. (To re-publish without changes, use Actions > Deploy site > Run workflow.)"
  exit 0
}
Write-Ok ("{0} changed file(s): {1}" -f $staged.Count, ($staged -join ", "))

# 3. Scan the ADDED lines of the staged changes for secrets
$patterns = @(
  'AIza[0-9A-Za-z_\-]{30,}',                      # Google API keys
  'script\.google\.com/macros/s/[A-Za-z0-9_\-]{20,}', # Apps Script web-app URLs
  'ghp_[0-9A-Za-z]{30,}', 'github_pat_[0-9A-Za-z_]{30,}', # GitHub tokens
  '-----BEGIN [A-Z ]*PRIVATE KEY-----'
)
if (Test-Path "js/secrets.js") {
  $content = Get-Content -Raw -Path "js/secrets.js"
  foreach ($m in [regex]::Matches($content, ":\s*'([^']{6,})'")) {
    $patterns += [regex]::Escape($m.Groups[1].Value)
  }
}
$added = (git diff --cached -U0 --no-color | Where-Object { $_ -match '^\+' -and $_ -notmatch '^\+\+\+ ' }) -join "`n"
foreach ($p in $patterns) {
  if ($added -match $p) {
    git reset -q
    Stop-Deploy "BLOCKED: your changes contain a secret (API key / Apps Script URL / value from js/secrets.js). Nothing was committed or pushed. Remove it and try again."
  }
}
Write-Ok "No secrets found in the changes"

if ($DryRun) {
  git reset -q
  Write-Host ""
  Write-Host "  Dry run finished - nothing was committed or pushed." -ForegroundColor Yellow
  exit 0
}

# 4. Commit and push
git commit -q -m $Message
if ($LASTEXITCODE -ne 0) { Stop-Deploy "Commit failed." }
Write-Ok "Committed: $Message"

git push -q origin main
if ($LASTEXITCODE -ne 0) { Stop-Deploy "Push failed. Check your internet connection / GitHub login." }
Write-Ok "Pushed to GitHub"

# 5. Where to watch
$remote = git remote get-url origin
$m = [regex]::Match($remote, 'github\.com[:/]([^/]+)/(.+?)(\.git)?$')
if ($m.Success) {
  $owner = $m.Groups[1].Value
  $repo = $m.Groups[2].Value
  Write-Host ""
  Write-Host "  GitHub is now publishing the site (about 1 minute):" -ForegroundColor Cyan
  Write-Host "    Progress: https://github.com/$owner/$repo/actions"
  Write-Host ("    Site:     https://{0}.github.io/{1}/" -f $owner.ToLower(), $repo)
}
Write-Host ""
