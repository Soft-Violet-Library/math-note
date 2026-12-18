# ============================================================
# sync_notes.ps1 — 수학/ 하위 모든 과목의 notes/md/*.md 및
#                  notes/log/*.md 를 수집해 data/notes.js 생성
# ============================================================
$ErrorActionPreference = "Stop"

$siteRoot = Split-Path -Parent $PSScriptRoot
$mathRoot = Split-Path -Parent $siteRoot
$outFile  = Join-Path $siteRoot "data\notes.js"
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $outFile) | Out-Null

# 제외할 폴더
$excludeDirs = @("수학_노트_사이트", "템플릿", "Takeout", ".git")

# 과목 메타데이터 (새 과목 폴더가 추가되면 자동으로 기본값 부여)
$subjectMeta = @{
    "Ergodic"        = @{ code = "ERG";  order = 1; desc = "Ergodic Theory with a view towards Number Theory (Einsiedler & Ward) 스터디 세미나 노트 & Q&A" }
    "ANT"            = @{ code = "ANT";  order = 2; desc = "Algebraic Number Theory (Stewart & Tall) 학습 노트 & Q&A" }
    "Measure Theory" = @{ code = "MEAS"; order = 3; desc = "Measure Theory & Real/Complex Analysis (Rudin) 학습 노트 & Q&A" }
    "현대대수"        = @{ code = "ALG";  order = 4; desc = "Modern Algebra II (Vector Spaces, Field Theory, Galois Theory, Ring/Group Theory) 정리·증명·문제집" }
    "해석적 정수론"    = @{ code = "ANNT"; order = 5; desc = "Introduction to Analytic Number Theory (Apostol) 챕터 요약 & 공부 기록" }
    "자유질문"        = @{ code = "MISC"; order = 6; desc = "특정 과목에 묶이지 않는 수학 자유질문 및 개념 메모" }
}

function Get-NoteCategory([string]$fileName, [string]$kind) {
    if ($kind -eq "log") { return "Q&A Log" }
    $lower = $fileName.ToLower()
    if ($lower -match "^nlm_") { return "NotebookLM" }
    if ($lower -match "notation") { return "Notations" }
    if ($lower -match "theorem|proof") { return "Theorems" }
    if ($lower -match "toolkit") { return "Toolkit" }
    if ($lower -match "solution") { return "Solutions" }
    if ($lower -match "exam|problem|example") { return "Problems" }
    if ($lower -match "guide") { return "Guide" }
    if ($lower -match "ch[\-_]?\d") { return "Chapter Note" }
    return "Note"
}

function Get-FirstHeading([string]$text, [string]$fallback) {
    foreach ($line in ($text -split "`r?`n")) {
        if ($line -match '^\s*#\s+(.+?)\s*$') {
            return ($Matches[1] -replace '`', '')
        }
    }
    return $fallback
}

function Get-Excerpt([string]$text) {
    $lines = $text -split "`r?`n"
    $headings = @()
    foreach ($line in $lines) {
        if ($line -match '^\s*##\s+(.+?)\s*$') {
            $h = $Matches[1] -replace '[`*_]', '' -replace '\$[^$]+\$', '' -replace '\s+', ' '
            $h = $h.Trim()
            if ($h) { $headings += $h }
            if ($headings.Count -ge 3) { break }
        }
    }
    if ($headings.Count -gt 0) {
        $joined = $headings -join " · "
        if ($joined.Length -gt 125) { return $joined.Substring(0, 125) + "…" }
        return $joined
    }
    return "수학 학습 노트"
}

$subjects = @()
$dirs = Get-ChildItem -LiteralPath $mathRoot -Directory | Where-Object { $excludeDirs -notcontains $_.Name }

foreach ($dir in $dirs) {
    $name = $dir.Name
    $meta = $subjectMeta[$name]
    if (-not $meta) {
        $code = ($name -replace '[^A-Za-z0-9가-힣]', '')
        if ($code.Length -gt 4) { $code = $code.Substring(0, 4).ToUpper() } else { $code = $code.ToUpper() }
        $meta = @{ code = $code; order = 50; desc = "$name 학습 노트" }
    }

    $noteItems = @()

    # 1. notes/md/*.md (정리 노트 — 일반 노트 먼저, nlm_ 이관 노트 뒤)
    $mdDir = Join-Path $dir.FullName "notes\md"
    if (Test-Path -LiteralPath $mdDir) {
        $mdFiles = Get-ChildItem -LiteralPath $mdDir -Filter "*.md" -File | Sort-Object @{Expression={ if ($_.Name -like "nlm_*") { 1 } else { 0 } }}, Name
        foreach ($f in $mdFiles) {
            $raw = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8)
            $noteItems += [ordered]@{
                id        = "md_" + $f.BaseName
                kind      = "note"
                fileName  = $f.Name
                title     = (Get-FirstHeading $raw $f.BaseName)
                category  = (Get-NoteCategory $f.Name "note")
                updatedAt = $f.LastWriteTime.ToString("yyyy-MM-dd")
                excerpt   = (Get-Excerpt $raw)
                content   = $raw
            }
        }
    }

    # 2. notes/log/*.md (대화 기록 / Q&A Study Log — 최신순)
    $logDir = Join-Path $dir.FullName "notes\log"
    if (Test-Path -LiteralPath $logDir) {
        $logFiles = Get-ChildItem -LiteralPath $logDir -Filter "*.md" -File | Sort-Object Name -Descending
        foreach ($f in $logFiles) {
            $raw = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8)
            $noteItems += [ordered]@{
                id        = "log_" + $f.BaseName
                kind      = "log"
                fileName  = $f.Name
                title     = (Get-FirstHeading $raw $f.BaseName)
                category  = "Q&A Log"
                updatedAt = $f.LastWriteTime.ToString("yyyy-MM-dd")
                excerpt   = (Get-Excerpt $raw)
                content   = $raw
            }
        }
    }

    $subjects += [ordered]@{
        id          = $name
        name        = $name
        folder      = $name
        code        = $meta.code
        order       = $meta.order
        description = $meta.desc
        notes       = $noteItems
    }
}

$subjects = @($subjects | Sort-Object { $_.order }, { $_.name })

$payload = [ordered]@{
    generatedAt = (Get-Date).ToString("yyyy-MM-dd HH:mm")
    subjects    = $subjects
}

$json = $payload | ConvertTo-Json -Depth 10
$jsContent = "// Auto-generated by scripts/sync_notes.ps1`nwindow.MATH_NOTES_DATA = $json;`n"
[System.IO.File]::WriteAllText($outFile, $jsContent, (New-Object System.Text.UTF8Encoding($false)))

$totalNotes = ($subjects | ForEach-Object { @($_.notes | Where-Object { $_.kind -eq 'note' }).Count } | Measure-Object -Sum).Sum
$totalLogs  = ($subjects | ForEach-Object { @($_.notes | Where-Object { $_.kind -eq 'log'  }).Count } | Measure-Object -Sum).Sum
Write-Output "Synced $($subjects.Count) subjects: $totalNotes notes + $totalLogs Q&A logs -> $outFile"
