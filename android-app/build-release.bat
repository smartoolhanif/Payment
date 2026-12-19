@echo off
setlocal
cd /d "%~dp0"
set "OUT_DIR=%~dp0..\release-apks"
if not exist "%OUT_DIR%" mkdir "%OUT_DIR%"

if not exist "app\release.keystore" (
  echo ERROR: app\release.keystore missing. Run generate-keystore.bat first.
  exit /b 1
)
if "%PAYNEST_KEY_ALIAS%"=="" set PAYNEST_KEY_ALIAS=paynest
if "%PAYNEST_KS_PASS%"=="" (
  echo ERROR: Set PAYNEST_KS_PASS environment variable first.
  exit /b 1
)
if "%PAYNEST_KEY_PASS%"=="" set PAYNEST_KEY_PASS=%PAYNEST_KS_PASS%

set "GRADLE_BIN=gradlew.bat"
if not exist "%GRADLE_BIN%" set "GRADLE_BIN=gradle"

call %GRADLE_BIN% assembleUserRelease assembleAdminRelease || exit /b 1

copy /Y "app\build\outputs\apk\user\release\app-user-release.apk" "%OUT_DIR%\paynest-user-release.apk" >nul
copy /Y "app\build\outputs\apk\admin\release\app-admin-release.apk" "%OUT_DIR%\paynest-admin-release.apk" >nul

certutil -hashfile "%OUT_DIR%\paynest-user-release.apk" SHA256 > "%OUT_DIR%\SHA256SUMS.txt"
certutil -hashfile "%OUT_DIR%\paynest-admin-release.apk" SHA256 >> "%OUT_DIR%\SHA256SUMS.txt"
echo Done! Signed APKs saved in release-apks\
endlocal
