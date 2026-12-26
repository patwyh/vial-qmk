$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Write-Host "Starting ErgoKeeb Firmware Studio on http://localhost:4173 ..." -ForegroundColor Cyan
Start-Process "http://localhost:4173"
node server.js
