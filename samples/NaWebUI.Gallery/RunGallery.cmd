@echo off
setlocal
cd /d "%~dp0..\.."
dotnet run --project samples\NaWebUI.Gallery\NaWebUI.Gallery.csproj --urls http://127.0.0.1:5180
