@echo off
:: 启动后端
start /B coc7e_backend.exe

:: 等待后端就绪
timeout /t 2 /nobreak >nul

:: 启动 Nginx
nginx -g "daemon off;"
