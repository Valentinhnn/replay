@echo off
title Replay - laisse cette fenetre ouverte
cd /d "%~dp0"
rem Deja lance : on ouvre juste la page
curl -s -m 2 -o nul http://127.0.0.1:8770/ && (start "" http://127.0.0.1:8770/ & exit /b)
if not exist dist call npm run build
call npx vite preview --port 8770 --strictPort --host 127.0.0.1 --open
pause
