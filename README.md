# Mockup Studio · 시안·목업 자동화

브랜드 톤과 채널 사이즈를 **한 번만 저장**해 두면, 시안/목업 이미지 작업의 반복 단계를 자동으로 처리합니다.

| 단계 | 누가 | 내용 |
|---|---|---|
| 1. 브리프 | 사람 | 브랜드 · 채널 · 주제 선택 |
| 2. 프롬프트·레퍼런스 | **자동** | 브랜드 톤/팔레트/채널 구도 규칙으로 프롬프트 조립, 레퍼런스 자동 선택 |
| 3. 이미지 생성 | 사람 | 회사 승인 계정의 제미나이 웹에서 생성 (추가 비용 없음) |
| 4. 사이즈 맞춤·저장 | **자동** | 채널 규격(X 16:9, 릴스 9:16, 장표 16:9 …)으로 자동 크롭·저장, 소요 시간 기록 |

- 서버가 없습니다. 모든 처리는 **브라우저 안에서만** 이뤄지며 입력/이미지는 어디에도 전송되지 않습니다.
- ⏱ **측정 리포트**: 기존 방식(Before)과 이 도구(After)의 시간을 같은 화면에서 재고 평균·단축률을 계산합니다.

## 내 PC에서 쓰기

```powershell
시안자동화_실행.bat        # 더블클릭 (Python 필요: py)
```

`brands/*.json` 과 `references/<브랜드>/` 이미지가 자동으로 화면에 반영됩니다(내 PC 안에서만).

## 폴더 구조

```
docs/            ← 웹앱(GitHub Pages 배포 대상). index.html, app.js, app.css
  data/          ← channels.json(채널 규격), brands.json(공개 예시 브랜드)
  local/         ← (자동 생성, 깃허브 제외) 내 PC 전용 브랜드·레퍼런스
brands/          ← 브랜드 프리셋(JSON). "public": true 인 것만 배포 데이터에 포함
references/      ← 레퍼런스 이미지 (깃허브 제외)
tools/           ← sync_local.py(데이터 동기화), capture.py(화면 캡처)
mockup.py        ← 같은 로직의 명령줄 버전 (/mockup 슬래시 명령에서 사용)
```

## 새 브랜드 추가

`brands/<이름>.json` (톤·팔레트·스타일·피할 것)을 만들고 `references/<이름>/` 에 레퍼런스 이미지를 넣으면 끝입니다.
JSON 형식은 [brands/demo-cafe.json](brands/demo-cafe.json) 을 참고하세요.
배포된 사이트에서는 화면 우측 상단 **＋ 브랜드 불러오기**로 JSON과 이미지를 함께 선택하면 **그 브라우저에만** 저장됩니다.

## GitHub Pages 배포

> ⚠️ **고객·광고주 자료는 올리지 않습니다.** `.gitignore` 가 `references/`, `outputs/`, `captures/`, `docs/local/`, `brands/`(데모 제외)를 막아 둡니다.
> 무료 개인 계정의 GitHub Pages 는 **공개(Public) 저장소**만 지원하므로, 이 저장소에는 가상의 데모 브랜드만 들어갑니다.

```powershell
cd 이_폴더
git init -b main
git add .
git status                       # references/, outputs/, captures/, docs/local/, 신세계몰.json 이 보이면 안 됩니다
git commit -m "Mockup Studio"
git remote add origin https://github.com/<내계정>/<저장소이름>.git
git push -u origin main
```

저장소 **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `/docs` → Save**
→ 1~2분 뒤 `https://<내계정>.github.io/<저장소이름>/` 에서 열립니다.

## 보안 원칙

- API Key를 사용하지 않습니다. (제미나이 웹은 사용자가 직접 로그인한 회사 승인 계정으로 사용)
- 외부 AI에 올리는 레퍼런스는 공개된 자료만 사용하고, 공개 전·광고주 비공개 자료는 올리지 않습니다.
- 회사 업무 자료를 개인 GitHub 에 올리기 전에는 사내 보안 담당자 확인을 받으세요.
