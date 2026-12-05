@echo off
chcp 65001 >nul
cd /d "%~dp0"
set "learning_node=node.exe"
if exist ".private\node-path.txt" set /p "learning_node="<".private\node-path.txt"
if exist "%learning_node%" goto start
where node.exe >nul 2>nul
if errorlevel 1 (
 echo 请先安装 Node.js 24 LTS 或更新版本，再重新打开此文件。
 pause
 exit /b 1
)
set "learning_node=node.exe"
:start
"%learning_node%" -e "const [major,minor]=process.versions.node.split('.').map(Number);process.exit(Number(major<24||major===24&&minor<13))"
if errorlevel 1 (
 echo 此项目需要 Node.js 24.13 或更新版本。安装后请关闭本窗口再试。
 pause
 exit /b 1
)
"%learning_node%" server/local.mjs --open
pause
