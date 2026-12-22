<#
.SYNOPSIS
    构建本版前端并生成单文件桌面程序。
#>
param(
    [string]$PythonExe = "python",
    [string]$OutputDir,
    [switch]$SkipInstall,
    [switch]$SkipFrontend,
    [switch]$Check
)

$ErrorActionPreference = "Stop"
$ProductName = "T3ROS版"
$Root = $PSScriptRoot
$FrontDir = Join-Path $Root "frontend"
$BackDir = Join-Path $Root "backend"
$FrontendBuildDir = Join-Path $Root ("artifacts\frontend-" + (Get-Date -Format "yyyyMMdd-HHmmss-fff"))
$Assets = if ($SkipFrontend -or $Check) { Join-Path $FrontDir "dist" } else { $FrontendBuildDir }
$Icon = Join-Path $Root "..\..\logo\机械臂点击-透明.ico"
$BuildDir = Join-Path $Root ("artifacts\" + (Get-Date -Format "yyyyMMdd-HHmmss-fff"))
if (-not $OutputDir) { $OutputDir = $BuildDir }
$OutputDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDir)
$Executable = Join-Path $OutputDir "$ProductName.exe"
$PythonExe = (Get-Command -Name $PythonExe -CommandType Application | Select-Object -First 1).Source

if (-not $SkipInstall -and -not $Check) {
    & $PythonExe -m pip install -r (Join-Path $BackDir "requirements-desktop.txt")
    if ($LASTEXITCODE -ne 0) { throw "桌面依赖安装失败" }
}

if (-not $SkipFrontend -and -not $Check) {
    $PreviousFrontendDist = $env:T3_FRONTEND_DIST
    $env:T3_FRONTEND_DIST = $FrontendBuildDir
    $null = New-Item -ItemType Directory -Path $FrontendBuildDir -Force
    Push-Location -LiteralPath $FrontDir
    try {
        if (-not $SkipInstall) {
            npm.cmd ci
            if ($LASTEXITCODE -ne 0) { throw "前端依赖安装失败" }
        }
        npm.cmd run build
        if ($LASTEXITCODE -ne 0) { throw "前端构建失败" }
    }
    finally {
        Pop-Location
        if ($null -eq $PreviousFrontendDist) { Remove-Item Env:T3_FRONTEND_DIST -ErrorAction SilentlyContinue }
        else { $env:T3_FRONTEND_DIST = $PreviousFrontendDist }
    }
}
if (-not (Test-Path -LiteralPath (Join-Path $Assets "index.html") -PathType Leaf)) {
    throw "前端资源不存在，请先构建本版前端。"
}
Push-Location -LiteralPath $BackDir
try {
    & $PythonExe -B -E -c "import desktop, PyInstaller, webview, uvicorn.protocols.websockets.websockets_sansio_impl"
    if ($LASTEXITCODE -ne 0) { throw "桌面入口或依赖检查失败" }
    if ($Check) {
        Write-Host "预检通过：$ProductName；解释器：$PythonExe"
        return
    }
    if (Test-Path -LiteralPath $Executable) { throw "目标文件已存在，请使用新的输出目录：$Executable" }
    $null = New-Item -ItemType Directory -Path $BuildDir
    $Options = @(
        "--onefile", "--noconsole", "--noupx", "--name", $ProductName,
        "--distpath", $OutputDir, "--workpath", (Join-Path $BuildDir "work"),
        "--specpath", $BuildDir, "--paths", $BackDir,
        "--icon", $Icon,
        "--add-data", "$Assets;frontend"
    )
    foreach ($Package in @("PyQt5","PyQt6","PySide2","PySide6","tkinter","numpy","scipy","matplotlib","pandas","IPython","pytest")) {
        $Options += @("--exclude-module", $Package)
    }
    foreach ($Module in @(
        "webview.platforms.winforms", "webview.platforms.edgechromium",
        "uvicorn.logging", "uvicorn.loops.asyncio", "uvicorn.protocols.http.h11_impl",
        "uvicorn.protocols.websockets.websockets_sansio_impl", "uvicorn.lifespan.on"
    )) {
        $Options += @("--hidden-import", $Module)
    }
    & $PythonExe -E -m PyInstaller @Options (Join-Path $BackDir "desktop.py")
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $Executable -PathType Leaf)) {
        throw "单文件桌面程序构建失败"
    }
    Get-FileHash -LiteralPath $Executable -Algorithm SHA256
}
finally { Pop-Location }
