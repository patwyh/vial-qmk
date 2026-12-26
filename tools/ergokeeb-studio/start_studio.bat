@echo off
title ErgoKeeb Firmware Studio
cd /d "%~dp0"
echo Starting ErgoKeeb Firmware Studio on http://localhost:4173 ...
start "" http://localhost:4173
node server.js
pause
