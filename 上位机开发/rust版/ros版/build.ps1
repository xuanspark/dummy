param(
    [string]$ToolRoot = 'E:\VSS',
    [string]$TargetDir,
    [string]$OutputDir,
    [int]$Jobs = 2,
    [switch]$SkipFrontend
)
$ErrorActionPreference = 'Stop'
$api = Join-Path $PSScriptRoot 'backend'
$ui = Join-Path $PSScriptRoot 'frontend'
$meta = Get-Content -Encoding UTF8 (Join-Path $ui 'package.json') -Raw | ConvertFrom-Json
$version = $meta.version
if (-not $OutputDir) { $OutputDir = Join-Path $PSScriptRoot "artifacts\$version" }
if (-not $TargetDir) { $TargetDir = Join-Path $api 'target' }
if (-not (Get-Command cargo.exe -ErrorAction SilentlyContinue)) {
    $env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"
}
if (-not (Get-Command cl.exe -ErrorAction SilentlyContinue)) {
    $vc = (Get-ChildItem "$ToolRoot\VC\Tools\MSVC" -Directory | Sort-Object Name -Descending | Select-Object -First 1).FullName
    $sdk = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows Kits\Installed Roots').KitsRoot10
    $kit = (Get-ChildItem "$sdk\Lib" -Directory | Where-Object {Test-Path "$($_.FullName)\um\x64\kernel32.lib"} | Sort-Object Name -Descending | Select-Object -First 1).Name
    $env:Path = "$vc\bin\Hostx64\x64;$sdk\bin\$kit\x64;$env:Path"
    $env:INCLUDE = "$vc\include;$sdk\Include\$kit\ucrt;$sdk\Include\$kit\um;$sdk\Include\$kit\shared;$sdk\Include\$kit\winrt"
    $env:LIB = "$vc\lib\x64;$sdk\Lib\$kit\ucrt\x64;$sdk\Lib\$kit\um\x64"
}
if (-not $SkipFrontend) {
    npm.cmd --prefix $ui run build
    if ($LASTEXITCODE) { throw '前端构建失败' }
}
if (-not (Test-Path -LiteralPath "$ui\dist\index.html")) { throw '缺少已构建的前端页面' }
$binary = if ($meta.name -eq 't3-rust-ros') { 't3-ros' } else { 't3-serial' }
$env:CARGO_TARGET_DIR = [IO.Path]::GetFullPath($TargetDir)
cargo.exe build --locked --release --features desktop --manifest-path "$api\Cargo.toml" -j $Jobs
if ($LASTEXITCODE) { throw '桌面程序构建失败' }
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$exe = Join-Path $OutputDir "$binary.exe"
Copy-Item -LiteralPath "$env:CARGO_TARGET_DIR\release\$binary.exe" -Destination $exe
Get-FileHash -LiteralPath $exe
