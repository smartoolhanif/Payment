@echo off
setlocal
cd /d "%~dp0\.."
set "OUT_DIR=%CD%\dist-cpanel"
set "PUBLIC_STAGE=%OUT_DIR%\public_html"
set "PRIVATE_STAGE=%OUT_DIR%\paynest_private"

if exist "%OUT_DIR%" rmdir /s /q "%OUT_DIR%"
mkdir "%PUBLIC_STAGE%"
mkdir "%PRIVATE_STAGE%"

echo [1/4] Building React frontend (VITE_USE_MOCK=false)...
set VITE_USE_MOCK=false
set VITE_API_BASE=/api/v1
call npm run build || exit /b 1

echo [2/4] Staging public_html\...
xcopy /E /I /Y dist\* "%PUBLIC_STAGE%\" >nul
copy /Y public\.htaccess "%PUBLIC_STAGE%\.htaccess" >nul
copy /Y public\.user.ini "%PUBLIC_STAGE%\.user.ini" >nul
copy /Y public\render.php "%PUBLIC_STAGE%\render.php" >nul
mkdir "%PUBLIC_STAGE%\api" "%PUBLIC_STAGE%\install" "%PUBLIC_STAGE%\downloads"
copy /Y public\api\index.php "%PUBLIC_STAGE%\api\index.php" >nul
copy /Y public\install\index.php "%PUBLIC_STAGE%\install\index.php" >nul
if exist "release-apks\paynest-user-release.apk" copy /Y "release-apks\paynest-user-release.apk" "%PUBLIC_STAGE%\downloads\" >nul

echo [3/4] Staging paynest_private\...
copy /Y backend\bootstrap.php "%PRIVATE_STAGE%\" >nul
copy /Y backend\cron.php "%PRIVATE_STAGE%\" >nul
copy /Y backend\.env.example "%PRIVATE_STAGE%\.env.example" >nul
xcopy /E /I /Y backend\app "%PRIVATE_STAGE%\app\" >nul
xcopy /E /I /Y backend\config "%PRIVATE_STAGE%\config\" >nul
xcopy /E /I /Y backend\database "%PRIVATE_STAGE%\database\" >nul
xcopy /E /I /Y backend\routes "%PRIVATE_STAGE%\routes\" >nul
xcopy /E /I /Y backend\cli "%PRIVATE_STAGE%\cli\" >nul
xcopy /E /I /Y backend\tests "%PRIVATE_STAGE%\tests\" >nul
mkdir "%PRIVATE_STAGE%\storage\logs" "%PRIVATE_STAGE%\storage\backups" "%PRIVATE_STAGE%\storage\uploads" "%PRIVATE_STAGE%\storage\cache" "%PRIVATE_STAGE%\storage\private_apks"
copy /Y backend\storage\.htaccess "%PRIVATE_STAGE%\storage\.htaccess" >nul
if exist "release-apks\paynest-admin-release.apk" copy /Y "release-apks\paynest-admin-release.apk" "%PRIVATE_STAGE%\storage\private_apks\" >nul

echo [4/4] Creating ZIP archives via PowerShell...
powershell -NoProfile -Command "Compress-Archive -Path '%PUBLIC_STAGE%\*' -DestinationPath '%OUT_DIR%\public_html.zip' -Force"
powershell -NoProfile -Command "Compress-Archive -Path '%PRIVATE_STAGE%\*' -DestinationPath '%OUT_DIR%\paynest_private.zip' -Force"

echo Done! Upload dist-cpanel\public_html.zip and dist-cpanel\paynest_private.zip to cPanel.
endlocal
