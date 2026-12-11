param(
    [ValidateSet('local', 'ros2')]
    [string]$Edition = 'local',
    [ValidatePattern('^https?://[A-Za-z0-9.\-\[\]:]+/?$')]
    [string]$BackendUrl,
    [ValidateRange(1024, 65535)]
    [int]$FrontendPort,
    [string]$PythonPath,
    [switch]$Show,
    [switch]$DevTools
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not $PythonPath) {
    $pythonCommand = Get-Command python.exe -ErrorAction SilentlyContinue
    if (-not $pythonCommand) {
        throw '未找到python.exe，请通过-PythonPath指定解释器。'
    }
    $PythonPath = $pythonCommand.Source
}

$launchArguments = @('-m', 'desktop.webview2_dev', '--edition', $Edition)
if ($BackendUrl) { $launchArguments += @('--backend-url', $BackendUrl) }
if ($FrontendPort) { $launchArguments += @('--frontend-port', $FrontendPort) }
if ($Show) { $launchArguments += '--show' }
if ($DevTools) { $launchArguments += '--devtools' }

$process = Start-Process -FilePath $PythonPath -ArgumentList $launchArguments `
    -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru
Write-Output "原生WebView2开发版已启动，进程$($process.Id)。Vue仍由Vite提供热更新，运行日志位于desktop/artifacts。"
