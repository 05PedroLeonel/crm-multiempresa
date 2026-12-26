@echo off
title CRM
cd /d "%~dp0"
node -v >nul 2>nul
if errorlevel 1 goto semnode
node iniciar.mjs %*
echo.
pause
exit /b

:semnode
echo.
echo   Falta o Node.js, o programa que faz o CRM rodar. E gratis.
echo.
echo   1. Vou abrir a pagina nodejs.org. Baixe a versao LTS para Windows.
echo   2. Instale clicando em Next ate o fim.
echo   3. Feche esta janela e abra o INICIAR de novo.
echo.
start "" https://nodejs.org
pause
