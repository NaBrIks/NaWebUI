@echo off
setlocal
cd /d "%~dp0"
set ASPNETCORE_URLS=http://127.0.0.1:5190
echo Starting NaWebUI Controller Demo at http://127.0.0.1:5190
dotnet run --no-launch-profile --project "%~dp0NaWebUI.ControllerDemo.csproj" --urls http://127.0.0.1:5190
endlocal
