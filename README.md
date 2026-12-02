# wedding-frontend

픽셀 방명록 프론트엔드. 백엔드는 `wedding-backend` 레포.

[pixelguestbook.com](https://pixelguestbook.com) 에서 영감을 받아 직접 설계·구현했습니다 (그림, 코드, 폰트는 모두 직접 만들거나 공식 라이선스로 사용).

> 코드가 어떻게 동작하는지 자세한 설명은 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) 참고.

## 구조 (npm workspaces)

```
apps/
├─ guest-web/     하객 화면 — TypeScript + Vite + PixiJS v8
└─ admin-web/     관리자 화면 — React + Vite
packages/
└─ api/           두 화면이 같이 쓰는 API 타입과 호출 코드 (@wedding/api)
tools/
└─ background/    식장 배경 이미지 후처리 스크립트 (상단 + 반복 타일)
```

## 실행

Node 22.12 이상이 필요하다 (`.nvmrc`: 24.12.0).

```bash
nvm use 24.12.0
npm install
npm run dev:guest   # http://localhost:5173
npm run dev:soon    # "곧 열려요" 안내 페이지 (배포 중인 화면)
npm run dev:admin   # http://localhost:5174
```

## 배경 이미지 다시 만들기

`tools/background/source/` 에 `top_full.png`, `middle_full.png` 를 넣고 실행하면
`apps/guest-web/src/assets/backgrounds/` 에 webp 가 만들어진다. (Python, Pillow, NumPy 필요)

```bash
python tools/background/make_background.py
```

식장 배경, 신랑·신부 캐릭터처럼 바뀌지 않는 이미지는 프로젝트에 포함하고,
하객이 만든 이미지만 백엔드를 통해 S3 에 저장한다.
