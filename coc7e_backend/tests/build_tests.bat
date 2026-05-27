@echo off
setlocal enabledelayedexpansion
echo Building C tests...

echo.
echo === test_utils ===
gcc -o test_utils.exe test_utils.c ../utils.c -I.. -Wall
if %errorlevel% equ 0 (
    echo Success! Running...
    test_utils.exe
) else (
    echo Compile failed!
)

echo.
echo === test_auth ===
gcc -o test_auth.exe test_auth.c ../auth.c ../utils.c ../sqlite3.c -I.. -Wall -lws2_32
if %errorlevel% equ 0 (
    echo Success! Running...
    test_auth.exe
) else (
    echo Compile failed!
)

echo.
echo Done.
pause
