@echo off
setlocal enabledelayedexpansion

:: Create temp folder
if not exist "%~dp0temp" mkdir "%~dp0temp"
set "TMP=%~dp0temp"
set "TEMP=%~dp0temp"

:: Compile command
echo Compiling COC7e backend...
gcc -o coc7e_backend.exe simple_backend.c room_context.c utils.c ai_bridge.c auth.c db.c sqlite3.c cJSON.c config_loader.c logger.c game_actions.c -L. -lcurl -lws2_32 -lpthread
if %errorlevel% equ 0 (
    echo Success! Executable: simple_backend.exe
) else (
    echo Compile failed! Error code: %errorlevel%
)

pause