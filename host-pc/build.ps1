<#
.SYNOPSIS
    构建普通版前端，并检查后端依赖。
#>
param(
    [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$FrontDir = Join-Path $Root "frontend"
$BackDir = Join-Path $Root "backend"

if (-not $SkipInstall) {
    Push-Location $FrontDir
    try {
        npm.cmd ci
    }
    finally {
        Pop-Location
    }
}

Push-Location $FrontDir
try {
    npm.cmd run build
}
finally {
    Pop-Location
}

if (-not (Test-Path (Join-Path $FrontDir "dist\index.html"))) {
    throw "前端构建没有生成 dist/index.html"
}

if (-not $SkipInstall) {
    python -m pip install -r (Join-Path $BackDir "requirements.txt")
}

Write-Host "普通版构建完成：$FrontDir\dist" -ForegroundColor Green
