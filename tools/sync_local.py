#!/usr/bin/env python3
"""brands/*.json + references/ 를 웹앱이 읽을 수 있게 변환한다.

- docs/data/brands.json  : "public": true 인 브랜드만(깃허브에 올라가는 공개 데이터, 레퍼런스 이미지 없음)
- docs/local/            : 내 PC 전용(모든 브랜드 + 레퍼런스 복사본). .gitignore 로 깃허브에서 제외됨
"""
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
IMG = {".png", ".jpg", ".jpeg", ".webp"}
try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass


def main():
    public, local = [], []
    loc_dir = DOCS / "local"
    if loc_dir.exists():
        shutil.rmtree(loc_dir)
    (loc_dir / "refs").mkdir(parents=True)
    for jf in sorted((ROOT / "brands").glob("*.json")):
        b = json.loads(jf.read_text(encoding="utf-8"))
        key = jf.stem
        item = {k: b.get(k) for k in ("name", "tone", "palette", "style", "avoid", "reference_note")}
        item["key"] = key
        ref_dir = ROOT / b.get("reference_dir", f"references/{key}")
        refs = sorted(p for p in ref_dir.iterdir() if p.suffix.lower() in IMG) if ref_dir.exists() else []
        refs = refs[: int(b.get("reference_limit", 3))]
        urls = []
        for p in refs:
            dst = loc_dir / "refs" / key
            dst.mkdir(parents=True, exist_ok=True)
            shutil.copy2(p, dst / p.name)
            urls.append(f"local/refs/{key}/{p.name}".replace(" ", "%20"))
        local.append({**item, "refs": urls})
        if b.get("public"):
            public.append(item)
    (DOCS / "data").mkdir(exist_ok=True)
    (DOCS / "data" / "brands.json").write_text(json.dumps({"brands": public}, ensure_ascii=False, indent=2), encoding="utf-8")
    (loc_dir / "manifest.json").write_text(json.dumps({"brands": local}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"공개 브랜드 {len(public)}개(깃허브에 포함) / 내 PC 전용 브랜드 {len(local)}개(깃허브 제외)")


if __name__ == "__main__":
    main()
