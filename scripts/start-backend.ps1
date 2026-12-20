param(
    [int]$Port = 8190,
    [switch]$Release
)

$ErrorActionPreference = 'Stop'

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$junctionRoot = Join-Path $env:SystemDrive 'parameter-calculator-source'
$targetRoot = Join-Path $env:SystemDrive 'parameter-calculator-target-gnu'
$toolchain = 'stable-x86_64-pc-windows-gnu'

if (-not (Test-Path $junctionRoot)) {
    New-Item -ItemType Junction -Path $junctionRoot -Target $projectRoot | Out-Null
} else {
    $junction = Get-Item $junctionRoot
    if ($junction.LinkType -ne 'Junction' -or $junction.Target -notcontains $projectRoot) {
        throw "ASCII 路径已被其他目录占用：$junctionRoot"
    }
}

$env:PATH = "E:\mingw64\bin;$env:PATH"
$env:CARGO_TARGET_DIR = $targetRoot
$env:PARAMETER_BACKEND_PORT = $Port.ToString()

$buildArguments = @(
    'run', $toolchain, 'cargo', 'build',
    '--manifest-path', "$junctionRoot\backend\Cargo.toml",
    '--target', 'x86_64-pc-windows-gnu'
)
if ($Release) {
    $buildArguments += '--release'
}

& rustup @buildArguments
if ($LASTEXITCODE -ne 0) {
    throw "Rust 后端构建失败，退出码：$LASTEXITCODE"
}

$profile = if ($Release) { 'release' } else { 'debug' }
$backendPath = Join-Path $targetRoot "x86_64-pc-windows-gnu\$profile\dummy-parameter-backend.exe"
if (-not (Test-Path $backendPath)) {
    throw "未生成 Rust 后端可执行文件：$backendPath"
}

& $backendPath
