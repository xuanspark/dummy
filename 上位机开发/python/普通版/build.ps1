<#
.SYNOPSIS
    构建普通版前端，并检查后端依赖。
#>
param(
    [switch]$SkipInstall
)

$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
$FrontDir = Join-Path $Root "前端"
$BackDir = Join-Path $Root "后端"

if (-not $SkipInstall) {
    Push-Location $FrontDir
    try {
        npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw "前端依赖安装失败" }
    }
    finally {
        Pop-Location
    }
}

Push-Location $FrontDir
try {
    npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "前端构建失败" }
}
finally {
    Pop-Location
}

if (-not (Test-Path (Join-Path $FrontDir "dist\index.html"))) {
    throw "前端构建没有生成 dist/index.html"
}

if (-not $SkipInstall) {
    python -m pip install -r (Join-Path $BackDir "requirements.txt")
    if ($LASTEXITCODE -ne 0) { throw "后端依赖安装失败" }
}

Write-Host "普通版构建完成：$FrontDir\dist" -ForegroundColor Green
