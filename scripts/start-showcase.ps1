<#
.SYNOPSIS
    Starts the application on this computer and makes it reachable on the internet through an ngrok tunnel.

.DESCRIPTION
    For a temporary showcase, not a deployment. Starts, in this order:
      1. the PostgreSQL container speklaiku-pg (restart policy set to unless-stopped),
      2. the API (dotnet run, https launch profile) in its own window,
      3. the frontend (npm run dev) in its own window,
      4. ngrok http 5173 on the given static domain in its own window.
    Only the Vite dev server is tunnelled: it forwards /api to the API, so the browser sees one origin.

    The connection string is built from the container's settings and passed to the API window through the
    environment. It is never printed or written to a file. Parts that are already running are not started again.

    Needs Docker Desktop (running), the .NET SDK, Node.js with frontend dependencies installed (npm ci), and ngrok
    with an authtoken added (ngrok config add-authtoken). Runs in Windows PowerShell 5.1 and PowerShell 7.

.PARAMETER Domain
    The ngrok static domain, without https://.

.PARAMETER LocalMapData
    Also start the local map data copy (scripts/local-map-data.ps1) and make the API use it as its map data server,
    for when the public Overpass server does not answer.

.EXAMPLE
    .\scripts\start-showcase.ps1

.EXAMPLE
    .\scripts\start-showcase.ps1 -LocalMapData

.EXAMPLE
    .\scripts\start-showcase.ps1 -Domain example-name.ngrok-free.app
#>
param(
    [string]$Domain = 'peculiar-lung-magnolia.ngrok-free.dev',
    [switch]$LocalMapData
)

# Not 'Stop': Windows PowerShell 5.1 turns a program's stderr output into an error record when the output is
# redirected. Every program call checks its exit code instead.
$ErrorActionPreference = 'Continue'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$ContainerName = 'speklaiku-pg'
$DatabasePort = 5432
$ApiPort = 7254
$FrontendPort = 5173
$NgrokInspectorPort = 4040
# 127.0.0.1, not localhost: the copy listens only on IPv4 (README "Local map data copy").
$LocalMapDataAddress = 'http://127.0.0.1:12345/'

# Checks IPv4 and IPv6 separately: on Windows the Vite dev server listens only on ::1.
function Test-Port([int]$Port) {
    foreach ($address in [System.Net.IPAddress]::Loopback, [System.Net.IPAddress]::IPv6Loopback) {
        $client = New-Object System.Net.Sockets.TcpClient($address.AddressFamily)
        try {
            $client.Connect($address, $Port)
            return $true
        }
        catch {
            # Not listening on this address; try the next one.
        }
        finally {
            $client.Dispose()
        }
    }
    return $false
}

function Wait-Port([int]$Port, [string]$Name, [int]$TimeoutSeconds) {
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while (-not (Test-Port $Port)) {
        if ((Get-Date) -gt $deadline) {
            throw "$Name did not start listening on port $Port within $TimeoutSeconds seconds. Check its window."
        }
        Start-Sleep -Seconds 2
    }
}

# Opens a new PowerShell window that keeps running on its own, so closing one window does not stop the others.
function Start-Window([string]$Title, [string]$Command) {
    $fullCommand = "`$Host.UI.RawUI.WindowTitle = '$Title'; $Command"
    Start-Process -FilePath 'powershell.exe' -WorkingDirectory $RepoRoot `
        -ArgumentList '-NoExit', '-NoProfile', '-Command', $fullCommand | Out-Null
}

foreach ($program in 'docker', 'dotnet', 'npm', 'ngrok') {
    if (-not (Get-Command $program -ErrorAction SilentlyContinue)) {
        throw "'$program' was not found. Install it, or restart the terminal after installing it."
    }
}
if (-not (Test-Path (Join-Path $RepoRoot 'frontend\node_modules'))) {
    throw "Frontend dependencies are missing. Run 'npm ci' in the frontend folder first."
}

# 1. Database
docker info --format '{{.ServerVersion}}' *> $null
if ($LASTEXITCODE -ne 0) {
    throw 'Docker is not running. Open Docker Desktop, wait until it has started, then run this script again.'
}
docker update --restart unless-stopped $ContainerName | Out-Null
if ($LASTEXITCODE -ne 0) { throw "The container $ContainerName was not found." }
docker start $ContainerName | Out-Null
if ($LASTEXITCODE -ne 0) { throw "The container $ContainerName could not be started." }

$containerSettings = @{}
foreach ($line in (docker inspect $ContainerName --format '{{range .Config.Env}}{{println .}}{{end}}')) {
    $name, $value = $line -split '=', 2
    if ($name) { $containerSettings[$name] = $value }
}
$databaseUser = $containerSettings['POSTGRES_USER']
$databaseName = $containerSettings['POSTGRES_DB']
if (-not $databaseName) { $databaseName = $databaseUser }

Write-Host "Waiting for the database ($ContainerName)..."
$deadline = (Get-Date).AddSeconds(60)
do {
    if ((Get-Date) -gt $deadline) { throw "The database in $ContainerName did not become ready within 60 seconds." }
    Start-Sleep -Seconds 1
    docker exec $ContainerName pg_isready -U $databaseUser -d $databaseName *> $null
} while ($LASTEXITCODE -ne 0)

if ($LocalMapData) {
    & (Join-Path $PSScriptRoot 'local-map-data.ps1') start
    if ($LASTEXITCODE -ne 0) { throw 'The local map data copy did not start. See the messages above.' }
}

# 2. API. The settings reach the new window through the inherited environment, not the command line.
if (Test-Port $ApiPort) {
    Write-Host "The API is already running on port $ApiPort."
    if ($LocalMapData) {
        Write-Host 'To make it use the local map data copy, close the API window and run this script again.'
    }
}
else {
    $previousConnectionString = $env:ConnectionStrings__DefaultConnection
    $previousMapDataServer = $env:MapData__MainServer
    try {
        $env:ConnectionStrings__DefaultConnection = "Host=localhost;Port=$DatabasePort;Database=$databaseName;" +
            "Username=$databaseUser;Password=$($containerSettings['POSTGRES_PASSWORD'])"
        if ($LocalMapData) { $env:MapData__MainServer = $LocalMapDataAddress }
        Start-Window 'Spek laiku - API' 'dotnet run --project .\backend\src\SpekLaiku.Api --launch-profile https'
    }
    finally {
        $env:ConnectionStrings__DefaultConnection = $previousConnectionString
        $env:MapData__MainServer = $previousMapDataServer
    }
    Write-Host 'Waiting for the API (the first start builds it, which can take a minute)...'
    Wait-Port $ApiPort 'The API' 180
}

# 3. Frontend
if (Test-Port $FrontendPort) {
    Write-Host "The frontend is already running on port $FrontendPort."
}
else {
    Start-Window 'Spek laiku - frontend' 'Set-Location .\frontend; npm run dev'
    Write-Host 'Waiting for the frontend...'
    Wait-Port $FrontendPort 'The frontend' 60
}

# 4. Tunnel
if (Test-Port $NgrokInspectorPort) {
    Write-Host 'ngrok is already running. Close its window and run this script again to restart it.'
}
else {
    Start-Window 'Spek laiku - ngrok' "ngrok http $FrontendPort --url=https://$Domain"
    Wait-Port $NgrokInspectorPort 'ngrok' 30
}

Write-Host ''
Write-Host "The showcase is running at https://$Domain"
Write-Host "Requests through the tunnel can be watched at http://127.0.0.1:$NgrokInspectorPort"
Write-Host 'To stop it, close the API, frontend and ngrok windows, then run: docker stop speklaiku-pg'
if ($LocalMapData) { Write-Host 'and stop the local map data copy: .\scripts\local-map-data.ps1 stop' }
