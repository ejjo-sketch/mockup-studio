#!/usr/bin/env python3
"""결과 보고용 화면 캡처 3장을 captures/ 에 저장한다. (로컬 서버가 127.0.0.1:8765 에서 실행 중이어야 함)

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
    shots = [
        ("1_브리프.png", "?demo=1", "#brand option", False),
        ("2_프롬프트_레퍼런스.png", "?demo=2", "#refs a", False),
        ("3_사이즈맞춤_결과.png", "?demo=3", "#results .res", True),
    ]
    for name, q, wait, full in shots:
        pg.goto(BASE + q)
        pg.wait_for_selector(wait, state="attached", timeout=20000)
        pg.wait_for_timeout(1500)
        pg.add_style_tag(content='.toast{display:none!important}')
        pg.screenshot(path=str(OUT / name), full_page=True)
        print("SAVED", OUT / name)
    b.close()
sys.exit(0)
