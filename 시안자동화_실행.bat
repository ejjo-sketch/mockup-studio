@echo off
chcp 65001 >nul
cd /d %~dp0
py tools\sync_local.py
start "" http://127.0.0.1:8765
py -m http.server 8765 --bind 127.0.0.1 --directory docs
