@echo off
rem Uygulamayi bu klasordeki haliyle, gercek kayitlarin kopyasiyla dener. Yazilanlar bu tarayicida kalir, gercek kayitlara gitmez.
title Dolfin Proje - gercek verilerle deneme
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js bulunamadi: https://nodejs.org & pause & exit /b 1)
node araclar\sunucu.js --gercek || pause
