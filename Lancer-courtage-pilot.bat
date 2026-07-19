@echo off
chcp 65001 >nul
title courtage-pilot — serveur local (NE PAS FERMER CETTE FENETRE)
cd /d "%~dp0web"

echo ============================================================
echo    COURTAGE-PILOT — demarrage du serveur local
echo ------------------------------------------------------------
echo    - Laisse cette fenetre OUVERTE tant que tu utilises l'appli.
echo    - Quand "Ready" s'affiche, ouvre dans ton navigateur :
echo.
echo          http://localhost:3001/login
echo.
echo    - Pour tout arreter : ferme cette fenetre (ou Ctrl + C).
echo ============================================================
echo.

if not exist "node_modules" (
  echo [1/2] Premiere utilisation : installation des dependances...
  call npm install
  echo.
)

echo [2/2] Lancement du serveur...
echo.
call npm run dev

echo.
echo ------------------------------------------------------------
echo  Le serveur s'est arrete.
echo ------------------------------------------------------------
pause
