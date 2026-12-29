# Starts Redis (Docker), two Node APIs, then Nginx on port 5000.
# Stop any backend already listening on port 5000 before running this.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"

docker start chat-redis 2>$null
if ($LASTEXITCODE -ne 0) {
  docker run -d --name chat-redis -p 6379:6379 redis:7-alpine
}

function Start-Api($name, $port) {
  $cmd = "cd `"$backend`"; `$env:PORT='$port'; `$env:INSTANCE_ID='$name'; `$env:REDIS_URL='redis://127.0.0.1:6379'; node app.js"
  Start-Process powershell -ArgumentList "-NoExit", "-Command", $cmd
  Write-Host "Started $name on port $port"
}

Start-Api "api-1" 5001
Start-Api "api-2" 5002

Write-Host ""
Write-Host "Now start Nginx with:"
Write-Host "  nginx -p `"$root\nginx`" -c `"$root\nginx\nginx.conf`""
Write-Host "Frontend stays on http://localhost:5000/api — Nginx owns port 5000."
