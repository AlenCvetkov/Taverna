@echo off
setlocal
cd /d "%~dp0"
title Taverna Demo
if not exist "runtime\bin\java.exe" goto missing
if not exist "taverna.jar" goto missing
echo Taverna DEMO - local session only. All changes reset on restart.
echo Please keep this window open during the test.
"runtime\bin\java.exe" --enable-native-access=ALL-UNNAMED -XX:TieredStopAtLevel=1 -jar "taverna.jar" --demo
if errorlevel 1 pause
exit /b
:missing
echo Extract the entire ZIP file before opening Taverna Demo.
pause
exit /b 1
