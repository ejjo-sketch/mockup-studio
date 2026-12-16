@echo off
chcp 65001 > nul
cd /d "%~dp0"
echo Mockup Studio 를 시작합니다. (종료: 이 창 닫기)
start "" http://127.0.0.1:8765/
py -m http.server 8765 --bind 127.0.0.1 --directory docs
