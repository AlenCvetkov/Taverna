@echo off
setlocal
cd /d "%~dp0"
title Taverna Phone
echo Use only on trusted Wi-Fi. This is a temporary HTTP demo with sample data.
set "TAVERNA_WIFI_IP="
for /f "delims=" %%i in ('powershell.exe -NoProfile -Command "Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' -and $_.NetAdapter.HardwareInterface } | Sort-Object { $_.NetIPv4Interface.InterfaceMetric } | Select-Object -First 1 -ExpandProperty IPv4Address | Select-Object -First 1 -ExpandProperty IPAddress"') do set "TAVERNA_WIFI_IP=%%i"
if not defined TAVERNA_WIFI_IP (
  echo No connected local network found. Connect to Wi-Fi or use Taverna Demo.cmd.
  pause
  exit /b 1
)
echo Local adapter: %TAVERNA_WIFI_IP%
if not exist "runtime\bin\java.exe" goto missing
if not exist "taverna.jar" goto missing
echo Taverna DEMO - one phone and this PC. All changes reset on restart.
echo Please keep this window open during the test.
"runtime\bin\java.exe" --enable-native-access=ALL-UNNAMED -XX:TieredStopAtLevel=1 -jar "taverna.jar" --demo --phone
if errorlevel 1 pause
exit /b
:missing
echo Extract the entire ZIP file before opening Taverna Demo.
pause
exit /b 1
