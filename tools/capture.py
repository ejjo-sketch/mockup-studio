#!/usr/bin/env python3
"""결과 보고용 화면 캡처를 captures/ 에 저장한다. (로컬 서버가 127.0.0.1:8765 에서 실행 중이어야 함)
필요: py -m pip install playwright   (브라우저는 설치된 Edge를 그대로 사용)
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(__file__).resolve().parents[1] / "captures"
OUT.mkdir(exist_ok=True)
BASE = "http://127.0.0.1:8765/"

with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge")
    pg = b.new_page(viewport={"width": 1360, "height": 900}, device_scale_factor=1)
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    shots = [
        ("0_첫화면.png", "", "#empty", False),
        ("1_입력과_해석.png", "?demo=1", "#slides .slide", False),
        ("2_프롬프트_3안.png", "?demo=2", "#slides .tab.on", False),
        ("3_사이즈맞춤_결과.png", "?demo=3", "#results .res", True),
    ]
    for name, q, wait, full in shots:
        pg.goto(BASE + q)
        pg.wait_for_selector(wait, state="attached", timeout=30000)
        pg.wait_for_timeout(2500)
        pg.add_style_tag(content=".toast{display:none!important}")
        pg.screenshot(path=str(OUT / name), full_page=full)
        print("SAVED", OUT / name)
    print("JS errors:", errs)
    b.close()
sys.exit(0)
