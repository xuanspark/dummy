param(
    [ValidateSet('local', 'ros2')]
    [string]$Edition = 'local',
    [string]$BackendUrl,
    [int]$FrontendPort,
    [string]$PythonPath,
    [switch]$Show,
    [switch]$Check
)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
if (-not $PythonPath) {
    $PythonPath = (Get-Command python.exe -ErrorAction Stop).Source
}
$launchArguments = @('-m', 'desktop.tauri_dev', '--edition', $Edition)
if ($BackendUrl) { $launchArguments += @('--backend-url', $BackendUrl) }
if ($FrontendPort) { $launchArguments += @('--frontend-port', $FrontendPort) }
if ($Show) { $launchArguments += '--show' }
if ($Check) { $launchArguments += '--check' }

Push-Location $projectRoot
try {
    & $PythonPath @launchArguments
    exit $LASTEXITCODE
} finally {
    Pop-Location
}
