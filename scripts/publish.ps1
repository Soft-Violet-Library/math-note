# ============================================================
# publish.ps1 — 전 과목 notes/md/*.md 동기화 + GitHub Pages 자동 배포
# ============================================================
param(
    [string]$Message = "Update math study notes"
)
$ErrorActionPreference = "Stop"

$siteRoot = Split-Path -Parent $PSScriptRoot
powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "sync_notes.ps1")

$status = git -C $siteRoot status --porcelain
if (-not $status) {
    Write-Output "No changes to publish."
    exit 0
}

git -C $siteRoot add -A
git -C $siteRoot commit -m $Message
git -C $siteRoot push origin main
Write-Output "Published -> https://soft-violet-library.github.io/math-note/"
