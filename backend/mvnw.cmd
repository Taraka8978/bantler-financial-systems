@echo off
@REM Licensed to the Apache Software Foundation (ASF) under one
@REM or more contributor license agreements.  See the NOTICE file
@REM distributed with this work for additional information
@REM regarding copyright ownership.  The ASF licenses this file
@REM to you under the Apache License, Version 2.0 (the
@REM "License"); you may not use this file except in compliance
@REM with the License.  You may obtain a copy of the License at
@REM
@REM   http://www.apache.org/licenses/LICENSE-2.0
@REM
@REM Unless required by applicable law or agreed to in writing,
@REM software distributed under the License is distributed on an
@REM "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
@REM KIND, either express or implied.  See the License for the
@REM specific language governing permissions and limitations
@REM under the License.

setlocal

if "%JAVA_HOME%"=="" (
  if exist "%USERPROFILE%\.jdk\jdk-25\jdk-25.0.2\bin\java.exe" (
    set "JAVA_HOME=%USERPROFILE%\.jdk\jdk-25\jdk-25.0.2"
  )
)

@REM Find project base directory
set "MAVEN_PROJECTBASEDIR=%MAVEN_BASEDIR%"
if "%MAVEN_PROJECTBASEDIR%"=="" (
  set "MAVEN_PROJECTBASEDIR=%~dp0"
)
if "%MAVEN_PROJECTBASEDIR:~-1%"=="\" set "MAVEN_PROJECTBASEDIR=%MAVEN_PROJECTBASEDIR:~0,-1%"

@REM Read distributionUrl from maven-wrapper.properties
set "MVNW_REPOURL="
for /f "usebackq tokens=1,2 delims==" %%A in ("%MAVEN_PROJECTBASEDIR%\.mvn\wrapper\maven-wrapper.properties") do (
  if "%%A"=="distributionUrl" set "DISTRIBUTION_URL=%%B"
)

if "%DISTRIBUTION_URL%"=="" (
  echo Error: distributionUrl not found in .mvn\wrapper\maven-wrapper.properties 1>&2
  exit /b 1
)

if "%MAVEN_USER_HOME%"=="" (
  set "MAVEN_USER_HOME=%USERPROFILE%\.m2"
)

for %%F in ("%DISTRIBUTION_URL%") do set "DIST_ZIP=%%~nxF"
set "DIST_NAME=%DIST_ZIP:-bin.zip=%"
set "DIST_DIR=%MAVEN_USER_HOME%\wrapper\dists\%DIST_NAME%"
set "MVN_CMD=%DIST_DIR%\%DIST_NAME%\bin\mvn.cmd"

if not exist "%MVN_CMD%" (
  echo Bootstrapping Apache Maven from %DISTRIBUTION_URL% ...
  powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    "$ErrorActionPreference='Stop'; " ^
    "$distDir='%DIST_DIR%'; " ^
    "$zipPath=Join-Path $distDir '%DIST_ZIP%'; " ^
    "New-Item -ItemType Directory -Force -Path $distDir | Out-Null; " ^
    "[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; " ^
    "Invoke-WebRequest -Uri '%DISTRIBUTION_URL%' -OutFile $zipPath; " ^
    "Expand-Archive -Path $zipPath -DestinationPath $distDir -Force; " ^
    "Remove-Item $zipPath -Force"
  if errorlevel 1 (
    echo Error: Failed to download or extract Maven distribution. 1>&2
    exit /b 1
  )
)

if not exist "%MVN_CMD%" (
  echo Error: Maven binary not found at %MVN_CMD% 1>&2
  exit /b 1
)

call "%MVN_CMD%" %*
exit /b %errorlevel%
