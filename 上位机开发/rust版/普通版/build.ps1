param(
    [string]$ToolRoot = 'E:\VSS',
    [string]$TargetDir,
    [string]$OutputDir,
    [int]$Jobs = 2,
    [switch]$SkipFrontend,
    [switch]$DevBackend
)
$ErrorActionPreference = 'Stop'
$api = Join-Path $PSScriptRoot 'backend'
$ui = Join-Path $PSScriptRoot 'frontend'
$meta = Get-Content -Encoding UTF8 (Join-Path $ui 'package.json') -Raw | ConvertFrom-Json
$version = $meta.version
$frontendBuildDir = Join-Path $PSScriptRoot ("artifacts\frontend-" + (Get-Date -Format 'yyyyMMdd-HHmmss-fff'))
if (-not $OutputDir) { $OutputDir = Join-Path $PSScriptRoot "artifacts\$version" }
if (-not $TargetDir) { $TargetDir = Join-Path $api 'target' }
$binary = if ($meta.name -eq 't3-rust-ros') { 't3-ros' } else { 't3-serial' }

function Start-DevBackend {
    $port = if ($binary -eq 't3-ros') { 8138 } else { 8137 }
    $listeners = Get-NetTCPConnection -State Listen | Where-Object LocalPort -eq $port
    if ($listeners) {
        throw "端口 $port 已被占用（进程 $($listeners.OwningProcess -join ', ')），请先核对运行中的服务。"
    }

    # 开发模式只构建后端，不能复用可能带有旧来源端口的桌面程序。
    cargo.exe build --locked --no-default-features --bin $binary --manifest-path "$api\Cargo.toml" -j $Jobs
    if ($LASTEXITCODE) { throw '开发后端构建失败' }
    if (-not $env:T3_DATA_DIR) {
        $env:T3_DATA_DIR = Join-Path $env:LOCALAPPDATA "T3\rust-local\v$version"
    }
    $exe = Join-Path $env:CARGO_TARGET_DIR "debug\$binary.exe"
    $service = Start-Process -FilePath $exe -ArgumentList '--headless', '--port', "$port" -WorkingDirectory $api -WindowStyle Hidden -PassThru
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        if ($service.HasExited) { throw "$binary 启动失败，退出码 $($service.ExitCode)。" }
        $ready = Get-NetTCPConnection -State Listen | Where-Object {
            $_.LocalAddress -eq '127.0.0.1' -and $_.LocalPort -eq $port -and $_.OwningProcess -eq $service.Id
        }
        if ($ready -and -not $service.HasExited) {
            Write-Output "$binary 已启动：127.0.0.1:$port（进程 $($service.Id)）"
            return
        }
        Start-Sleep -Milliseconds 200
    } while ($timer.Elapsed.TotalSeconds -lt 10)
    throw "未确认 $binary 进程 $($service.Id) 正在监听端口 $port，请核对该进程。"
}

$original = @{}
foreach ($name in 'Path', 'INCLUDE', 'LIB', 'CARGO_TARGET_DIR', 'T3_DATA_DIR') {
    $original[$name] = [Environment]::GetEnvironmentVariable($name)
}
try {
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
    $env:CARGO_TARGET_DIR = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($TargetDir)
    if ($DevBackend) {
        Start-DevBackend
        return
    }
    if (-not $SkipFrontend) {
        $env:T3_FRONTEND_DIST = $frontendBuildDir
        New-Item -ItemType Directory -Force -Path $frontendBuildDir | Out-Null
        npm.cmd --prefix $ui run build
        if ($LASTEXITCODE) { throw '前端构建失败' }
    }
    $assets = if ($SkipFrontend) { Join-Path $ui 'dist' } else { $frontendBuildDir }
    if (-not (Test-Path -LiteralPath "$assets\index.html")) { throw '缺少已构建的前端页面' }
    cargo.exe build --locked --release --features desktop --manifest-path "$api\Cargo.toml" -j $Jobs
    if ($LASTEXITCODE) { throw '桌面程序构建失败' }
    New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
    $exe = Join-Path $OutputDir "$binary.exe"
    Copy-Item -LiteralPath "$env:CARGO_TARGET_DIR\release\$binary.exe" -Destination $exe
    Get-FileHash -LiteralPath $exe
} finally {
    foreach ($name in $original.Keys) {
        [Environment]::SetEnvironmentVariable($name, $original[$name])
    }
}
