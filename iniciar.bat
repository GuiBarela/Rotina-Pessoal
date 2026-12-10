@echo off
title Painel de rotina
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js nao encontrado. Instale em https://nodejs.org ^(versao 22 ou mais nova^). & pause & exit /b 1)
node --disable-warning=ExperimentalWarning server.js --open
pause
