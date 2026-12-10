@echo off
title Painel de rotina
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js nao encontrado. Rode o instalar.ps1 ou instale em https://nodejs.org ^(versao 22.5 ou mais nova^). & pause & exit /b 1)
node -e "const [a,b]=process.versions.node.split(\".\").map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)" || (echo Seu Node.js e antigo. Atualize para a versao 22.5 ou mais nova em https://nodejs.org & node -v & pause & exit /b 1)
node --disable-warning=ExperimentalWarning server.js --open
pause
