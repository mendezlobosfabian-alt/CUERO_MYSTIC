@echo off
setlocal
cd /d "%~dp0"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$port = 5500; $server = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue; if (-not $server) { Start-Process -FilePath 'py' -ArgumentList @('-m','http.server','5500','--bind','127.0.0.1') -WorkingDirectory '%~dp0' -WindowStyle Hidden; Start-Sleep -Seconds 2 }; Start-Process 'http://127.0.0.1:5500/#catalogo'"

endlocal
