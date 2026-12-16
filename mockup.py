#!/usr/bin/env python3
"""mockup.py - 브랜드 프리셋 + 채널 사이즈로 시안/목업 이미지를 생성한다.

흐름: 프롬프트 조립 -> 이미지 생성(Gemini API) -> 채널 사이즈로 맞춤 -> 폴더 저장 -> 소요시간 로그

사용 예:
  py mockup.py --list
  py mockup.py --brand demo-cafe --channel 장표 --subject "아침 햇살 속 라떼 한 잔" --n 3
  py mockup.py --brand demo-cafe --channel x --subject "신메뉴 출시" --dry-run     # 프롬프트만 확인
  py mockup.py --brand demo-cafe --channel 릴스 --subject "테스트" --backend mock   # API 없이 흐름 테스트

API Key는 환경변수 GEMINI_API_KEY 로만 읽는다(코드/채팅/로그에 남기지 않는다).
모델은 환경변수 GEMINI_IMAGE_MODEL 로 바꿀 수 있다(기본: gemini-2.5-flash-image).
"""
import argparse
import base64
import csv
import io
import json
import mimetypes
import os
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass

ROOT = Path(__file__).resolve().parent
OUT_ROOT = ROOT / "outputs"
IMG_EXT = {".png", ".jpg", ".jpeg", ".webp"}
DEFAULT_MODEL = "gemini-2.5-flash-image"


def die(msg, code=1):
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(code)


def load_json(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        die(f"파일이 없습니다: {path}")
    except json.JSONDecodeError as e:
        die(f"JSON 형식 오류: {path} ({e})")


def list_brands():
    d = ROOT / "brands"
    return sorted(p.stem for p in d.glob("*.json")) if d.exists() else []


def load_channels():
    return load_json(ROOT / "docs" / "data" / "channels.json")


def resolve_channel(name, cfg):
    key = name.strip().lower()
    key = cfg.get("aliases", {}).get(name.strip(), cfg.get("aliases", {}).get(key, key))
    if key not in cfg["channels"]:
        avail = ", ".join(list(cfg["channels"]) + list(cfg.get("aliases", {})))
        die(f"알 수 없는 채널: {name}. 사용 가능: {avail}")
    return key, cfg["channels"][key]


def resolve_brand(name):
    stem = re.sub(r"[^0-9A-Za-z가-힣_-]", "", name.strip())
    match = [b for b in list_brands() if b.lower() == stem.lower()]
    if not match:
        die(f"알 수 없는 브랜드: {name}. 등록된 브랜드: {', '.join(list_brands()) or '(없음)'}")
    return match[0], load_json(ROOT / "brands" / f"{match[0]}.json")


def find_references(brand_key, brand, limit=3):
    ref_dir = ROOT / brand.get("reference_dir", f"references/{brand_key}")
    if not ref_dir.exists():
        return []
    files = sorted(p for p in ref_dir.iterdir() if p.suffix.lower() in IMG_EXT)
    return files[: int(brand.get("reference_limit", limit))]


def build_prompt(brand, channel, subject):
    palette = ", ".join(brand.get("palette", []))
    style = ", ".join(brand.get("style", []))
    avoid = ", ".join(brand.get("avoid", []))
    lines = [
        f"Create a high-quality marketing mockup image for: {channel['label']}.",
        f"Subject: {subject}",
        f"Brand tone: {brand.get('tone', '')}",
        f"Color palette: {palette}",
        f"Visual style: {style}",
        f"Composition: {channel['hint']}. Aspect ratio {channel['aspect']}.",
        f"Avoid: {avoid}.",
        "Do not include any text, logos or watermarks in the image.",
    ]
    if brand.get("reference_note"):
        lines.append(f"Reference note: {brand['reference_note']}")
    return "\n".join(l for l in lines if l.split(": ", 1)[-1].strip())


def gemini_generate(prompt, refs, aspect, model, api_key, timeout=120):
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    parts = []
    if refs:
        parts.append({"text": "Use the attached reference images only as a style/tone reference (do not copy them)."})
        for p in refs:
            mime = mimetypes.guess_type(p.name)[0] or "image/png"
            parts.append({"inlineData": {"mimeType": mime, "data": base64.b64encode(p.read_bytes()).decode()}})
    parts.append({"text": prompt})
    body = {
        "contents": [{"parts": parts}],
        "generationConfig": {"responseModalities": ["TEXT", "IMAGE"], "imageConfig": {"aspectRatio": aspect}},
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            data = json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:300]
        die(f"Gemini API 오류 {e.code}: {detail}", 3)
    except urllib.error.URLError as e:
        die(f"Gemini API 연결 실패: {e.reason}", 3)
    for cand in data.get("candidates", []):
        for part in cand.get("content", {}).get("parts", []):
            inline = part.get("inlineData") or part.get("inline_data")
            if inline and inline.get("data"):
                return base64.b64decode(inline["data"])
    reason = (data.get("promptFeedback") or {}).get("blockReason") or "이미지가 응답에 없음"
    die(f"이미지를 받지 못했습니다: {reason}", 3)


def mock_generate(palette, idx):
    """API 없이 파이프라인(사이즈 맞춤/저장)을 시험하기 위한 가짜 이미지(정방형 그라데이션)."""
    from PIL import Image, ImageDraw

    def hexcolor(s, default):
        m = re.search(r"#([0-9A-Fa-f]{6})", s or "")
        return tuple(int(m.group(1)[i:i + 2], 16) for i in (0, 2, 4)) if m else default

    c1 = hexcolor(palette[0] if palette else "", (245, 230, 211))
    c2 = hexcolor(palette[2] if len(palette) > 2 else "", (47, 74, 58))
    size = 1024
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        t = y / (size - 1)
        row = tuple(int(c1[i] * (1 - t) + c2[i] * t) for i in range(3))
        for x in range(size):
            px[x, y] = row
    d = ImageDraw.Draw(img)
    d.ellipse([size * 0.3, size * 0.3, size * 0.7, size * 0.7], outline=(255, 255, 255), width=12)
    d.text((24, 24), f"MOCK #{idx}", fill=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def fit_to_size(image_bytes, size):
    """비율을 유지한 채 target을 꽉 채우도록 확대/축소(cover)한 뒤 가운데를 잘라 target 사이즈로 맞춘다."""
    from PIL import Image

    tw, th = size
    img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    scale = max(tw / img.width, th / img.height)
    nw, nh = round(img.width * scale), round(img.height * scale)
    img = img.resize((nw, nh), Image.LANCZOS)
    left, top = (nw - tw) // 2, (nh - th) // 2
    return img.crop((left, top, left + tw, top + th))


def main():
    ap = argparse.ArgumentParser(description="브랜드 톤 + 채널 사이즈에 맞춘 시안/목업 이미지 생성")
    ap.add_argument("--list", action="store_true", help="등록된 브랜드와 채널 목록 보기")
    ap.add_argument("--brand")
    ap.add_argument("--channel")
    ap.add_argument("--subject", default="")
    ap.add_argument("--n", type=int, default=3, help="후보 개수(1~4)")
    ap.add_argument("--dry-run", action="store_true", help="프롬프트만 출력하고 생성하지 않음")
    ap.add_argument("--backend", choices=["manual", "gemini", "mock"], default="manual",
                    help="manual=프롬프트·레퍼런스만 준비(무료, 제미나이 웹에서 생성) / gemini=API(유료 결제 필요) / mock=테스트")
    ap.add_argument("--fit", nargs="+", metavar="IMG", help="내려받은 이미지를 --channel 사이즈로 맞춰 저장")
    args = ap.parse_args()

    cfg = load_channels()
    if args.list:
        print("브랜드:", ", ".join(list_brands()) or "(없음)")
        for k, v in cfg["channels"].items():
            print(f"채널 {k}: {v['label']} / {v['aspect']} / {v['size'][0]}x{v['size'][1]}")
        print("별칭:", ", ".join(f"{a}->{k}" for a, k in cfg.get("aliases", {}).items()))
        return

    if args.fit:
        if not args.channel:
            die("--fit 은 --channel 이 필요합니다.", 2)
        ch_key, channel = resolve_channel(args.channel, cfg)
        bkey = resolve_brand(args.brand)[0] if args.brand else "etc"
        out_dir = OUT_ROOT / bkey / datetime.now().strftime("%Y%m%d-%H%M%S")
        out_dir.mkdir(parents=True, exist_ok=True)
        for i, f in enumerate(args.fit, 1):
            fp = Path(f)
            if not fp.exists():
                die(f"파일이 없습니다: {fp}")
            img = fit_to_size(fp.read_bytes(), tuple(channel["size"]))
            path = out_dir / f"{ch_key}_{i}.png"
            img.save(path, "PNG")
            print(f"SAVED: {path}")
        print(f"DONE: {len(args.fit)}장 / {channel['size'][0]}x{channel['size'][1]} / 폴더={out_dir}")
        return

    if not (args.brand and args.channel and args.subject.strip()):
        die("--brand, --channel, --subject 는 모두 필요합니다. (--list 로 목록 확인)", 2)
    n = max(1, min(4, args.n))
    brand_key, brand = resolve_brand(args.brand)
    ch_key, channel = resolve_channel(args.channel, cfg)
    prompt = build_prompt(brand, channel, args.subject.strip())
    refs = find_references(brand_key, brand)

    print(f"브랜드={brand_key} 채널={ch_key} ({channel['aspect']}, {channel['size'][0]}x{channel['size'][1]}) 후보={n} 레퍼런스={len(refs)}장")
    print("--- 프롬프트 ---")
    print(prompt)
    print("----------------")
    if args.dry_run:
        print("DRY-RUN: 생성하지 않았습니다.")
        return

    if args.backend == "manual":
        import shutil
        import subprocess
        out_dir = OUT_ROOT / brand_key / datetime.now().strftime("%Y%m%d-%H%M%S")
        (out_dir / "refs").mkdir(parents=True, exist_ok=True)
        for rp in refs:
            shutil.copy2(rp, out_dir / "refs" / rp.name)
        full = prompt + f"\nGenerate {n} variations. Output aspect ratio {channel['aspect']}."
        (out_dir / "prompt.txt").write_text(full + "\n", encoding="utf-8")
        try:
            subprocess.run("clip", input=full.encode("utf-16"), check=True, shell=True)
            copied = "프롬프트를 클립보드에 복사했습니다."
        except Exception:
            copied = "클립보드 복사 실패: prompt.txt를 열어 복사하세요."
        print("MANUAL 모드(무료): 아래 순서로 진행하세요.")
        print(f" 1) {copied}")
        print(f" 2) gemini.google.com(회사 승인 계정)에서 이미지 생성 선택 -> refs 폴더 이미지 {len(refs)}장 첨부 -> 붙여넣기(Ctrl+V) -> 실행")
        print(f"    refs 폴더: {out_dir / 'refs'}")
        print(f" 3) 마음에 드는 이미지를 다운로드한 뒤: py mockup/mockup.py --brand {brand_key} --channel {ch_key} --fit <다운로드한 파일들>")
        print(f"DONE: 준비 완료 / 폴더={out_dir}")
        return

    api_key = ""
    if args.backend == "gemini":
        api_key = os.environ.get("GEMINI_API_KEY", "").strip()
        if not api_key:
            die("환경변수 GEMINI_API_KEY 가 설정되어 있지 않습니다. (키는 채팅에 붙여넣지 말고 환경변수로만 설정하세요)", 4)
    model = os.environ.get("GEMINI_IMAGE_MODEL", DEFAULT_MODEL)

    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    out_dir = OUT_ROOT / brand_key / stamp
    out_dir.mkdir(parents=True, exist_ok=True)
    start = time.time()
    saved = []
    for i in range(1, n + 1):
        if args.backend == "gemini":
            raw = gemini_generate(prompt, refs, channel["aspect"], model, api_key)
        else:
            raw = mock_generate(brand.get("palette", []), i)
        img = fit_to_size(raw, tuple(channel["size"]))
        path = out_dir / f"{ch_key}_{i}.png"
        img.save(path, "PNG")
        saved.append(path)
        print(f"SAVED: {path}")
    elapsed = round(time.time() - start, 1)

    (out_dir / "prompt.txt").write_text(prompt + "\n", encoding="utf-8")
    log = OUT_ROOT / "log.csv"
    new = not log.exists()
    with log.open("a", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        if new:
            w.writerow(["일시", "브랜드", "채널", "후보수", "생성시간(초)", "백엔드", "폴더"])
        w.writerow([datetime.now().strftime("%Y-%m-%d %H:%M:%S"), brand_key, ch_key, n, elapsed, args.backend, str(out_dir)])
    print(f"DONE: {len(saved)}장 / {elapsed}초 / 폴더={out_dir}")


if __name__ == "__main__":
    main()
