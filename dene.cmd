@echo off
rem Uygulamayi bu klasordeki haliyle dener: ornek veri, gizli pencere, hicbir sey yayinlanmaz.
title Dolfin Proje - test
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js bulunamadi: https://nodejs.org & pause & exit /b 1)
node araclar\sunucu.js --gizli || pause
