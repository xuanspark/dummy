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
    $pythonCommand = Get-Command pythonw.exe -ErrorAction SilentlyContinue
    if (-not $pythonCommand) {
        throw '未找到pythonw.exe，请安装桌面依赖或通过-PythonPath指定解释器。'
    }
    $PythonPath = $pythonCommand.Source
}

$launchArguments = @('-m', 'desktop.app', '--edition', $Edition)
if ($BackendUrl) { $launchArguments += @('--backend-url', $BackendUrl) }
if ($FrontendPort) { $launchArguments += @('--frontend-port', $FrontendPort) }
if ($Show) { $launchArguments += '--show' }
if ($DevTools) { $launchArguments += '--devtools' }

$process = Start-Process -FilePath $PythonPath -ArgumentList $launchArguments `
    -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru
Write-Output "桌面开发版已在后台启动，进程$($process.Id)。默认最小化，请从任务栏打开；运行日志位于desktop/artifacts。"
