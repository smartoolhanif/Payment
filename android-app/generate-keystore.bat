@echo off
setlocal
if "%PAYNEST_KEY_ALIAS%"=="" set PAYNEST_KEY_ALIAS=paynest
if "%PAYNEST_KS_PASS%"=="" (
  set /p PAYNEST_KS_PASS=Enter new keystore password (min 8 chars): 
)
if "%PAYNEST_KEY_PASS%"=="" set PAYNEST_KEY_PASS=%PAYNEST_KS_PASS%

keytool -genkeypair -v ^
  -keystore app\release.keystore ^
  -alias "%PAYNEST_KEY_ALIAS%" ^
  -keyalg RSA -keysize 2048 -validity 10000 ^
  -storepass "%PAYNEST_KS_PASS%" ^
  -keypass "%PAYNEST_KEY_PASS%" ^
  -dname "CN=PayNest, OU=Platform, O=HanifYT, L=Dhaka, S=Dhaka, C=BD"

echo Generated app\release.keystore. Back it up safely and NEVER commit it to Git.
endlocal
