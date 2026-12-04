---
type: Reference
title: 구조와 동작 설명 (프론트엔드)
description: npm workspaces, 공유 API 패키지, PixiJS 하객 화면, 캐릭터 만들기 창, 배경 스크립트, 실행과 배포.
status: stable
generated: { by: claude-code/opus-5.5, at: 2026-12-04T10:00:00Z }
sources:
  - { id: api-package, resource: ../packages/api/src/, title: 공유 API 타입과 호출 }
  - { id: guest-web, resource: ../apps/guest-web/src/, title: 하객 화면 }
  - { id: vite-config, resource: ../apps/guest-web/vite.config.ts, title: 개발 서버 프록시 }
  - { id: vercel, resource: ../vercel.json, title: Vercel 빌드 설정 }
  - { id: vercel-rewrites, resource: ../apps/guest-web/vercel.json, title: Vercel 백엔드 연결 (rewrites) }
---

# 웨딩 방명록 — 구조와 동작 설명 (프론트엔드)

> 전체 구조와 백엔드 설명은 `wedding-backend` 레포의 `docs/ARCHITECTURE.md` 에 있다.
> 이 문서는 develop 브랜치의 코드를 설명한다. 구조가 바뀌면 함께 고친다 (갱신 시각은 위 `generated.at`, 변경 이력은 `docs/log.md`).

## 목차

0. [큰 그림](#0-큰-그림)
1. [레포 구조](#1-레포-구조)
2. [공유 패키지 @wedding/api](#2-공유-패키지-weddingapi)
3. [하객 화면 guest-web](#3-하객-화면-guest-web)
4. [관리자 화면 admin-web](#4-관리자-화면-admin-web)
5. [배경 이미지 스크립트](#5-배경-이미지-스크립트-toolsbackground)
6. [캐릭터 하나가 정원에 나타나기까지](#6-캐릭터-하나가-정원에-나타나기까지)
7. [현재 상태](#7-현재-상태)
8. [실행 방법](#8-실행-방법)
9. [공부 순서와 확인 질문](#9-공부-순서와-확인-질문)

---

## 0. 큰 그림

하객은 청첩장 링크로 식장 배경과 다른 하객들의 픽셀 캐릭터를 보고, 사진을 올려 자기 캐릭터를 만든다 (사진 없이는 만들 수 없다).
캐릭터는 백엔드가 AI 로 만들고(수십 초), 프론트는 그동안 주기적으로 상태를 확인한다.

```
guest-web (하객 화면) ── /api ──▶ Spring Boot 백엔드 ──▶ DB, AI(Gemini, PixelLab 예정), 이미지 저장소
admin-web (관리자)    ── /api ──▶
```

캐릭터 상태는 백엔드와 같은 기준을 쓴다.

```
pending_candidates ──▶ choosing ──▶ pending_sprite ──▶ complete
        └──── 실패 시 failed ──(다시 만들기, 기기당 5번)──▶ 실패한 단계부터 다시
```

---

## 1. 레포 구조

```
wedding-frontend/
├─ apps/
│  ├─ guest-web/           하객 화면 — TypeScript + Vite + PixiJS v8
│  │  ├─ src/
│  │  │  ├─ main.ts         전체 조립 (캔버스, 배경, 캐릭터, 폴링, 버튼)
│  │  │  ├─ config.ts       화면 상수 (걷는 속도, 폴링 간격 등)
│  │  │  ├─ scene/          PixiJS 로 그리는 것 (배경, 스크롤, 캐릭터)
│  │  │  ├─ ui/             HTML 로 그리는 것 (캐릭터 만들기 창, 사진 축소)
│  │  │  └─ assets/backgrounds/   식장 배경 webp
│  │  └─ vite.config.ts     개발 서버 프록시
│  └─ admin-web/            관리자 화면 — React + Vite (틀만)
├─ packages/api/            두 화면이 같이 쓰는 API 타입과 호출 코드
├─ tools/background/        배경 이미지 가공 스크립트 (Python)
├─ docs/                    이 문서
└─ package.json             npm workspaces 로 위 폴더를 묶음
```

**npm workspaces**: 루트 `package.json` 의 `"workspaces": ["apps/*", "packages/*"]` 가 폴더들을 하나로 묶는다.
루트에서 `npm install` 한 번이면 되고, 앱들이 `packages/api` 를 일반 라이브러리처럼 import 한다.

---

## 2. 공유 패키지 @wedding/api

- `types.ts`: 백엔드 응답 모양을 TypeScript 타입으로 정의 (`Character`, `MyCharacter`, `CharacterStatus` …).
  백엔드의 응답 record 와 모양이 같아야 한다.
- `client.ts`: API 호출 함수와 오류 타입.

```ts
const res = await fetch(`${baseUrl}${path}`, { credentials: 'include', ...init })
if (!res.ok) {
  const body = await res.json().catch(() => null)
  throw new ApiError(res.status, body?.code ?? 'UNKNOWN', body?.message ?? '잠시 후 다시 시도해 주세요.')
}
```

- `credentials: 'include'`: 기기 ID 쿠키를 같이 보낸다. 없으면 서버가 매번 새 기기로 본다.
- **기기 ID 사본**: 하객용 클라이언트는 응답 헤더 `X-Device-Id` 를 localStorage(`wg_device`)에 보관하고 매 요청에 같은 헤더로 보낸다.
  하객이 쿠키만 지우면 서버가 이 사본으로 같은 기기 ID 를 되살려 캐릭터를 또 만들 수 없다. localStorage 가 막힌 브라우저에서는 쿠키만으로 동작한다.
- 백엔드 오류는 `{ code, message }` 형식이라, 화면은 `code` 로 분기하고 `message` 를 그대로 보여 준다.

---

## 3. 하객 화면 guest-web

### PixiJS 기초

| 개념 | 설명 | 이 프로젝트에서 |
|---|---|---|
| `Application` | 캔버스와 그리기 엔진 | `main.ts` 에서 하나 |
| `Container` | 그림 묶음. 묶음을 옮기면 안의 것이 같이 움직임 | `world` (배경 + 캐릭터, 스크롤 대상) |
| `Sprite` | 이미지 한 장 | 배경 조각 |
| `AnimatedSprite` | 여러 프레임을 순서대로 재생 | 걷는 캐릭터 |
| `ticker` | 매 프레임(초당 약 60번) 실행되는 함수 | 캐릭터 이동 |

일반 HTML(div 수백 개) 대신 PixiJS 를 쓰는 이유: 캐릭터 수백 명이 동시에 걷고 프레임이 바뀌어도
그래픽카드(WebGL)로 그려서 휴대폰에서도 부드럽다.

### main.ts: 시작점

```ts
import './style.css'
import { startApp } from './app'
void startApp()   // 입장 화면 → 정원
```

(방명록이 완성되기 전에는 Vercel 환경변수 `VITE_COMING_SOON=true` 로 "곧 열려요" 안내 페이지만 배포했었다. 실제 방명록을 배포하면서 지웠다.)

**사이트 아이콘**: `public/` 의 하트 `favicon.svg`(우선) · `favicon.png` · `favicon.ico`(PNG 를 그대로 담은 ico) · `apple-touch-icon.png`. 일부 폰 브라우저(삼성 인터넷, 앱 안 브라우저)는 `<link>` 를 무시하고 `/favicon.ico` 를 직접 찾는데, 없어서(404) 처음 배포 때의 Vite 로고를 계속 보여 줬다. 관리자 화면도 같다.

`index.html` 의 `og:*` 메타 태그는 카카오톡 등으로 링크를 보냈을 때 보이는 미리보기(제목, 설명, `public/og.jpg`)다.
미리보기 이미지는 `tools/og/make_og.py` 가 정원 상단 배경 단상에 신랑·신부 대기 그림 첫 칸을 세워 1200x630 으로 잘라 만든다 (배경·신랑신부 그림을 바꾸면 다시 돌린다).
이미지를 바꾸면 `og:image` 주소의 `?v=` 숫자도 올린다 — 카카오톡은 이미지를 주소별로 오래 저장해서, 같은 주소면 예전 그림을 계속 보여 준다 (이미 보낸 링크는 카카오 개발자 사이트의 공유 디버거에서 캐시를 지워야 바뀐다).

### app.ts: 실제 방명록 조립

```ts
const app = new Application(); await app.init({ resizeTo: root, ... })   // 캔버스
const world = new Container()                                            // 스크롤로 같이 움직일 묶음
world.addChild(background.container, guests.view)                        // 배경 위에 캐릭터
app.ticker.add((ticker) => guests.tick(ticker.deltaMS, ...))             // 매 프레임 캐릭터 이동
await sync(); window.setInterval(sync, SYNC_INTERVAL_MS)                 // 10초마다 새 하객 확인
```

화면은 두 층이다. 배경과 캐릭터는 PixiJS 캔버스, 버튼과 만들기 창은 캔버스 위의 HTML. 입력창과 버튼은 HTML 이 다루기 쉽다.

**since 커서 폴링**: 처음엔 전체 목록을 받고, 응답의 `syncCursor` 를 다음 요청의 `since` 로 보내 바뀐 캐릭터만 받는다.

### scene/background.ts: 배경

상단 1장 + 반복 타일 n장을 세로로 이어 붙인다. 원본 폭이 1024px 이라 `scale = 화면폭 / 1024` 로 줄여 그린다.
하객이 늘면(60명당 1장) 타일을 더 붙여 정원이 길어진다.
식전 모드(한 장짜리 고정 배경)는 같은 `Background` 를 반환하는 함수를 하나 더 만들면 된다.

### scene/scroll.ts: 스크롤

드래그와 휠로 `world.y` 를 바꾸고, 배경 위나 아래를 넘지 않게 범위를 제한한다(clamp).
캔버스 안의 그림을 움직여야 해서 브라우저 기본 스크롤 대신 직접 구현했다.

### scene/guest.ts, scene/guests.ts: 캐릭터

**스프라이트시트 자르기**: 4열 x 3행 시트를 **왼쪽 위부터 읽은 12 프레임**으로 자른다 — 한 방향(오른쪽 보기)으로 한 번 걷는 동작이다.
(예전에는 행마다 앞/옆/뒤 방향이었다. AI 가 앞·뒷모습을 지어내면 칸마다 다른 사람처럼 보여서 한 방향으로 바꿨다. 백엔드 8장 걷기 시트.)

```ts
new Texture({ source: sheet.source, frame: new Rectangle(c * w, r * h, w, h) })
```

이미지를 실제로 나누지 않고 "같은 이미지의 이 사각형만 써라" 라고 지정해 메모리를 아낀다.
칸이 128px 미만(가짜 생성기의 64px 도트)이면 `scaleMode = 'nearest'` 로 키워도 흐려지지 않게,
그 이상(AI 그림을 192px 로 줄인 것)이면 `'linear'` 로 부드럽게 그린다. 192px 은 휴대폰 화면 밀도에 맞춘 크기라 거의 1:1 로 그려진다.
만들기 창의 후보·완료 이미지도 같은 이유로 CSS `image-rendering: pixelated` 를 쓰지 않는다.

**걷기 (매 프레임)**

```
목적지가 없으면: 잠깐 쉬었다가 걸을 수 있는 영역 안에서 랜덤 목적지 선택
x += (dx / 거리) * 속도 * 경과시간       // 목적지 방향으로 조금 이동
12 프레임을 차례로 재생 (한 칸 WALK_FRAME_MS = 150ms — 110ms 는 다리가 너무 바빠 보였다)
왼쪽으로 가면 좌우 반전 (scale.x 를 음수로), 거의 위아래로만 가면 보던 방향 그대로, 멈추면 첫 프레임
한 바퀴가 끝나 정지 칸(0번)으로 오면 이동도 멈추고 1~2초(WALK_PAUSE_MS) 서 있다가 걷는 칸(WALK_STILL_FRAMES 번)부터 다시 — onLoop
```

- 시트(백엔드가 만듦)는 4열 x 3행 12칸이고 **0번 칸만 정지 그림**, 1~11번은 걷는 그림이다 (`WALK_STILL_FRAMES = 1`). 모든 칸이 오른쪽을 본다.

- 경과 시간(`deltaMS`)을 곱해서, 폰 성능(초당 프레임 수)과 상관없이 같은 속도로 걷는다.
- 위치를 배경 원본 좌표로 저장하고 그릴 때만 배율을 곱한다. 화면 크기가 바뀌어도 배경의 같은 자리에 있다.
- `zIndex = y`: 아래쪽 캐릭터가 위쪽 캐릭터를 가려 앞뒤 원근감이 생긴다.
- `anchor.set(0.5, 1)`: 발 위치가 기준점. 그래서 백엔드 후처리가 캐릭터를 192px 캔버스 바닥에 붙인다.

**말풍선**: 10~30초마다 저절로, 또는 캐릭터를 탭하면 메시지가 뜬다.

**픽셀 말풍선 (`scene/bubble.ts` 의 `SpeechBubble`)**: 하객과 신랑·신부가 같이 쓴다. 그림은 `tools/bubble/make_bubble.py` 가
글자 지도(`#` 테두리, `o` 바탕)를 1칸 = 1픽셀 PNG 로 찍은 것 — 몸통 10x10, 말꼬리 5x3 (`assets/ui/bubble-*.png`). 흰 바탕 + 거의 검은 얇은 테두리 + 2칸 계단 모서리.
(처음 그린 코코아색 굵은 테두리 + 베이지 그림자 줄은 무거워 보여서 바꿨다.)
몸통은 `NineSliceSprite` 로 늘리고(네 모서리 3칸은 그대로라 계단 모서리가 안 깨진다), 통째로 2배 최근접 확대(`PIXEL`)해 도트가 또렷하다.
**글자도 말풍선도 한 글자씩**: 45ms(`TYPE_MS`) 마다 글자를 하나 늘리고, 그때마다 지금까지 나온 글자에 딱 맞게 말풍선 크기를 다시 맞춘다 (예시 방명록과 같은 방식).
폰과 PC 를 나눠 그린다 (`isWideStage`: 캐릭터 크기 80 이상 ≈ 무대 470px 이상이면 PC) — 폰은 글자 11px·여백 좌우 10·위아래 6px 로 작게(정원을 덜 가리게), PC 는 예전처럼 글자 15px·여백 14·9px. 크기는 그림 칸 단위(2px)로 늘려야 반 칸이 생겨 도트가 뭉개지지 않는다. 최대 폭은 신랑·신부 기본 멘트 중 긴 쪽이 딱 한 줄에 들어가는 폭이고, 더 긴 문장은 줄바꿈한다. 글자 크기가 화면마다 달라서 숫자 대신 이 문장을 재서 정한다 (글자 크기마다 한 번만).
글자 단위는 `Array.from(문장)` — 문자열 인덱스로 자르면 이모지가 반으로 잘린다. 그림은 정원을 그리기 전에 `loadBubbleArt()` 로 한 번 불러 둔다.
크기 관련 값(글자 크기 등)은 화면 크기가 바뀔 때만 다시 계산해 글자를 매 프레임 다시 그리지 않는다.

### scene/couple.ts: 단상 위 신랑·신부

신랑·신부는 걷지 않고 단상 위 정해진 자리(`config.ts` 의 `COUPLE_SPOTS`, 배경 원본 좌표의 발 위치)에 서서
대기 애니메이션(4x3 = 12프레임, 왼쪽 위부터 차례로)을 반복한다. 그림은 `assets/couple/*-idle.webp`.

- 그림 만들기: 백엔드 레포 `tools/character-art` 의 `convert.py sheet` 로 192px 칸에 맞춘 뒤, 어색한 칸은 다른 칸으로 바꿔 넣었다.
  무손실 webp 로 저장해 PNG 대비 용량을 줄였다.
- 속도: `AnimatedSprite.animationSpeed` 는 "60fps 기준 한 틱에 몇 프레임" 단위라 `1000 / COUPLE_FRAME_MS / 60` (160ms = 약 0.104. 120ms 는 바쁘고 200ms 는 느려서 그 사이).
  내부적으로 ticker 의 경과 시간을 반영하므로 폰 성능과 상관없이 같은 속도다.
- 신부는 6프레임 늦게 시작해 두 사람이 똑같이 움직이지 않게 한다.
- **말풍선**: 신랑 → (쉬기) → 신부 → (쉬기) → 신랑 … 한 명씩만 말해 겹치지 않는다 (`COUPLE_BUBBLE_MS` 4초, `COUPLE_BUBBLE_GAP_MS` 1.5초).
  입장 화면 뒤에서는 말하지 않고, 입장하고 2초(`COUPLE_FIRST_TALK_MS`) 뒤 신랑부터 시작한다 (`startTalking`). 안 그러면 들어오자마자 말풍선이 이미 떠 있었다.
  각자 기본 멘트(`@wedding/api` 의 `COUPLE_DEFAULT_MESSAGES`)와 관리자 멘트(`groomMessage`/`brideMessage`, 각 1개)를 번갈아 말한다. 관리자 멘트가 없으면 기본만.
  말풍선은 하객과 같은 `SpeechBubble`(`scene/bubble.ts`).
- **신부를 누르면 웨딩 갤러리**가 열린다. PixiJS 의 pointer 이벤트는 마우스 클릭과 손가락 탭을 같이 받는다.
  정원 스크롤은 캔버스를 끄는 동작이라, 신부 위에서 시작해 10px(`TAP_SLOP`) 넘게 끌고 뗀 것은 탭으로 치지 않는다.
  **신랑을 누르면 방명록 목록**이 열린다 (같은 방식). 신랑 기본 멘트도 "저를 누르면 방명록을 볼 수 있어요!".
- 크기: 하객과 같다. **폰에서는 신랑·신부와 하객 모두 기준(`CHARACTER_SIZE_RATIO`)의 1.25배**(`PHONE_CHARACTER_SCALE`, `config.ts` 의 `characterBodySize`) — 폰에서 캐릭터가 작아 보였다.
  처음엔 신랑·신부만 키웠는데, 하객 그림을 신랑 몸통에 맞춰 만들고 나니(백엔드 8장) 하객만 작아 보여서 모두 같게 했다. PC 는 그대로.
  말풍선도 같은 비율로 글자·여백을 키운다(`bubbleZoom`, 폰 11px → 14px). 폰/PC 구분과 이름표 크기는 기준 크기 그대로라 이름표는 커지지 않는다. 이름표는 예식 정보(`getGuestbook`)의 이름, 실패하면 "신랑"·"신부".
- 하객은 `WALK_AREA.top`(단상 아래)부터만 다녀서 겹치지 않는다. 그리는 순서는 배경 → 신랑·신부 → 하객.
- 두 사람은 꽃 장식(x 512) 양옆으로 가깝게 선다 (x 432 / 592). 이름표가 고정 크기라 가장 좁은 폰(375px)에서도 이름이 겹치지 않는 간격이다.
- 이름표 모양은 하객과 같은 `NAME_STYLE`(`scene/guest.ts`): 폰 13px · PC 16px (`nameFontSize`, 16px 은 폰에서 커 보였다), 보통 굵기, 반투명(0.6) 검은 테두리 3px + 아래 그림자. 캐릭터 크기에 비례해 키우면 PC 에서 너무 커 보였고, 그림자만 두면 밝은 단상 위에서 안 보였고, 불투명 4px 테두리는 너무 또렷했다.

**GuestLayer.apply()**: 서버에서 받은 캐릭터를 보고 추가·교체·제거한다.

| 서버 상태 | 정원 |
|---|---|
| 후보를 고르기 전 (`name` 이 null), 실패, 숨김 | 안 보임 |
| `pending_sprite` (골랐고 걷기 시트 준비 중) | **대기 모드**: 고른 정지 그림 한 장으로 꽃길 가운데(`WAITING_SPOT`, 배경 x 512 · y 1100 ±40)에 서서 "입장 대기 중..." 말풍선. 예전엔 단상 바로 아래라 신랑·신부 이름표와 말풍선을 가렸다 |
| `complete` | 걷기 시트로 걸어 다님. 대기 모드였으면 **같은 자리에서** 걷는 캐릭터로 바꾼다 (`position`) |

대기 모드는 `GuestSprite` 하나로 처리한다. 정지 그림을 앞/옆/뒤 세 방향 프레임에 모두 넣고, 걷기와 저절로 말하기를 끈다.

**떨어지며 입장 (`DROP`)**: 정원을 연 뒤 새로 "입장 대기" 로 나타나는 캐릭터(내가 방금 만든 캐릭터, 다른 하객이 방금 만든 캐릭터)는 위에서 떨어진다.
0.65초 동안 320px(배경 원본 기준) 위에서 점점 빨라지며(`1 - t²`) 내려오고, 닿으면 0.22초 동안 세로로 납작했다(0.78배, 가로는 반대로 넓게) 돌아온 뒤
이름표와 "입장 대기 중..." 말풍선이 뜬다. `view` 의 기준점이 발이라 납작해져도 발은 바닥에 붙어 있다.
페이지를 처음 열 때 이미 있던 캐릭터와 대기 → 걷기로 바뀌는 캐릭터는 떨어지지 않는다 (`GuestLayer.loaded`). 움직임 줄이기 설정을 켠 기기는 연출 없이 바로 보인다.

### ui/createCharacter.ts: 캐릭터 만들기 창

사진 → 캐릭터 1장 → 이름·메시지 순서로 진행한다 (예전엔 후보 4장 중에 골랐는데 고르는 단계를 없앴다). 화면은 항상 서버의 내 캐릭터 상태로 고른다.

```ts
function show(me: MyCharacter) {
  switch (me.status) {
    case 'pending_candidates': renderMaking(me); break           // 칸 하나 "옷 갈아입는 중..."
    case 'choosing':           renderInfo(후보 1장); break        // 만들어진 캐릭터 + 이름·대사 입력
    case 'pending_sprite':     renderEntering(me); break         // 창을 다시 열었을 때: "정원에 입장하는 중이에요"
    case 'complete':           renderDone(me); break
    case 'failed':             renderFailed(me); break
  }
}
```

| 단계 | 화면 | 서버 |
|---|---|---|
| 1 | 사진 고르기 주의사항(`photoTips`: 나 혼자, 되도록 전신, 얼굴이 잘 보이게, 흐리거나 어둡지 않게, 본인 사진만 + "사진은 만든 직후 삭제") → 사진 고르기 → "이 사진으로 만들기" | `createCharacter({ photo })` |
| 2 | "캐릭터 만드는 중": 칸 하나에 "옷 갈아입는 중..." + 움직이는 막대 | 2초마다 `getMyCharacter()` |
| 3 | 다 되면(`choosing`) 바로 "캐릭터가 완성됐어요!": 그림, 이름, 대사, 생성 | 생성 → `choose(candidateId, name, dialogue)` (서버는 여전히 후보 목록으로 내려주고, 1장을 그대로 보낸다) |
| 4 | 창이 닫히고 정원에 "입장 대기 중..." | 창이 닫혀 있어도 2초마다 확인 → 완성되면 정원 갱신, 실패하면 창을 열어 알림 |

- 고를 것이 없어서 "뒤로" 버튼은 뺐다. 이름·메시지는 "생성" 을 눌렀을 때 저장된다.
- **유효성 검사**: 버튼을 막아 두지 않고(왜 안 눌리는지 모른다) 눌렀을 때 검사해 무엇을 해야 하는지 알려 준다.
  사진이 없으면 "사진을 선택해 주세요." + 사진 칸 빨간 테두리. 이름(10자)·축하 메시지(50자)는 비었거나 길면 안내 + 그 칸 빨간 테두리 + 커서를 그 칸으로.
  입력 칸 오른쪽 아래에 글자 수(`3/10`), `maxlength` 로 더 못 쓰게 막지만 한글 조합 중에는 한 글자 넘게 들어갈 수 있어 길이도 다시 본다.
  상한은 `@wedding/api` 의 `CHARACTER_NAME_MAX_LENGTH` / `CHARACTER_DIALOGUE_MAX_LENGTH` (백엔드와 같은 값, 앞뒤 공백을 뺀 글자 수). 서버도 같은 규칙으로 한 번 더 검사한다.
- **확인 주기(`schedulePoll`)**: 후보를 만드는 중에는 창이 열려 있을 때만, 걷기 시트를 준비하는 중에는 창이 닫혀 있어도 확인한다.
  상태가 바뀌면 `onChange` 로 앱에 알려 정원을 바로 다시 불러온다.
- **동의 (`consentBox`)**: 사진 고르기 화면, "이 사진으로 만들기" 바로 위에 전체 동의 + [필수] 개인정보 수집·이용, [필수] 국외 이전(Google Gemini), [선택] 포트폴리오 활용.
  항목마다 "보기" 를 누르면 짧은 내용이 펼쳐진다 (문장마다 줄을 바꿔 보여 준다: 마침표 뒤 공백 → 줄바꿈 + `white-space: pre-line`). 필수가 빠지면 "필수 동의 항목에 체크해 주세요." + 상자 빨간 테두리. 체크 값은 사진과 함께 `createCharacter({ photo, consent })` 로 보내고 서버도 한 번 더 확인한다.
  선택 동의는 미리 체크해 두지 않는다 (기본으로 켜 두면 동의를 받은 것으로 보기 어렵다).
- **자리가 다 차면 창을 열지 않는다**: 서버는 AI 작업을 동시에 3개까지 처리한다. 아직 캐릭터가 없는 하객이 버튼을 누르면 창을 띄우기 전에
  `getMyCharacter()` → (없으면) `getCapacity()` 를 묻고, `busy` 면 창 대신 두 줄 안내("다른 하객이 먼저 캐릭터를 만들고 있어요." / "잠시 후 다시 눌러 주세요!", `showToast` 가 줄바꿈 문자에서 줄을 바꾼다)만 띄운다.
  이미 만들고 있거나 만든 하객은 진행 상황을 봐야 해서 그대로 연다. 확인에 실패하면 막지 않는다 (사진을 보낼 때 서버가 `GENERATION_BUSY` 로 한 번 더 막는다).
  창을 먼저 띄우고 물으면 열렸다가 바로 닫혀서, 묻고 나서 띄운다.
- **`resume()`**: 페이지를 열 때 한 번 내 캐릭터를 확인한다. "입장 대기 중" 에 새로고침해도 완성·실패를 계속 지켜본다.

**실패 화면**: `me.failureReason` 과 `me.retriesLeft` 로 내용을 고른다. 남은 횟수는 화면에 보여 주지 않는다.

| 경우 | 안내 | 다시 만들기 버튼 |
|---|---|---|
| `photo_rejected` | "이 사진으로는 만들 수 없었어요. 다른 사진으로…" | 다른 사진을 고르기 전에는 비활성 |
| `service_error` | "잠시 문제가 생겼어요. 잠시 후 다시 시도해 주세요." | "다시 시도하기" (사진을 바꾸는 것은 선택) |
| 후보를 이미 고른 뒤 실패 (`imageUrl` 있음) | 위와 같음 | 사진 칸 없이 "다시 시도하기" — 백엔드가 걷기 시트만 다시 만들고, 창이 닫혀 정원에서 다시 입장 대기 |
| `retriesLeft` 가 0 | "다시 만들기를 모두 사용했어요." | 없음 |

다시 만들기는 기기당 5번이다. 기기당 캐릭터가 1개라, 다 쓰면 그 기기로는 더 만들 수 없다.
`api.retry(photo?)` 는 사진이 없으면 빈 `FormData` 를 보낸다 (백엔드 `photo` 는 선택 파라미터).
사진 고르기 칸은 사진 화면과 실패 화면이 같이 쓰도록 `photoPicker()` 로 뺐다.

서버가 만드는 캐릭터는 1장이다. 비율(머리 크기)이 틀리면 서버가 알아서 한 번 다시 만들고, 하객은 결과만 받는다 (백엔드 8장).

화면이 "몇 단계인지" 를 따로 기억하지 않고 항상 서버 상태로 다시 결정한다.
그래서 창을 닫았다 열거나 새로고침해도 정확히 이어서 진행된다.

### ui/photo.ts: 업로드 전 사진 축소

폰 사진(5~10MB)을 1024px JPEG 로 줄여 보낸다. 전송이 빨라지고 AI 비용도 줄어든다.
`imageOrientation: 'from-image'` 로 세로로 찍은 사진이 눕지 않게 회전 정보를 반영한다.
확장자(.jpg/.jpeg/.png/.heic …)와 상관없이 브라우저가 열 수 있는 사진이면 모두 JPEG 로 바꿔 보내서, 서버의 형식 검사(`image/jpeg`·png·webp)에 걸리지 않는다 (.jpg 와 .jpeg 는 같은 JPEG 형식이라 따로 둘 필요도 없다).
브라우저가 못 여는 사진(일부 기기의 HEIC 등)은 `PhotoError` 로 "이 사진은 열 수 없어요. JPG 나 PNG 사진으로 골라 주세요." 를 보여 준다 (예전에는 "다시 시도해 주세요" 만 떠서 무엇이 문제인지 몰랐다).

### vite.config.ts: 개발 서버 프록시

```ts
proxy: { '/api': 'http://localhost:8080', '/files': 'http://localhost:8080' }
```

개발 중 프론트는 5173, 백엔드는 8080 포트다. 주소가 다르면 쿠키와 CORS 가 복잡해진다.
Vite 가 `/api` 요청을 백엔드로 대신 전달하면 브라우저는 같은 주소(5173)와만 통신하는 것으로 보여 쿠키 문제가 없다.

---

## 4. 관리자 화면 admin-web

React + Vite. 신랑·신부가 주로 폰으로 쓰므로 **폰 기준으로 만들고 넓은 화면은 덧붙였다** (mobile first, `src/index.css`).

- **틀**: 위 막대(제목, 나가기) + 본문(최대 600px) + **아래 탭 4개**(현황 · 예식 정보 · 갤러리 · 하객, 엄지로 누르기 좋은 자리).
  900px 이상(PC)에서는 아래 탭이 왼쪽 세로 메뉴가 된다. 아이폰 노치·홈 막대는 `viewport-fit=cover` + `env(safe-area-inset-*)` 로 피한다.
- **색**: 어두운 바탕에 층을 또렷하게 — 바탕 `#0b0b0e` < 위·아래 막대 `#141418` < 카드 `#1c1c22` < 카드 안 작은 카드 `#24242b`, 입력칸은 카드보다 어두운 `#111115` 로 파 놓았다.
  (처음엔 카드를 바탕 위 흰색 4% 로 칠해 바탕과 구분되지 않았다.) 강조색은 하트 분홍, 제목만 하객 화면과 같은 픽셀 폰트.
- **입력칸**: 글자 16px(아이폰은 16px 미만 입력칸을 누르면 화면을 확대한다), 높이 48px. 예식 정보는 섹션 카드로 나누고, 계좌는 작은 카드(예금주 / 은행 + 계좌번호),
  모든 글자 입력칸에 DB 컬럼 크기만큼 `maxLength` (`@wedding/api` 의 `GUESTBOOK_INFO_MAX_LENGTH`, 화면에 글자 수는 보이지 않음 — 이름 30, 장소 100, 주소·오시는 길 200, 멘트 100, 계좌는 jsonb 라 30/20/30).
  DB 보다 긴 값을 보냈다가 저장이 실패하는 일을 입력 단계에서 막는다. **저장 버튼은 화면 아래(탭 위)에 붙어 있어** 긴 양식 어디서든 바로 저장한다.
- **갤러리**: 폰 3열(넓으면 4열) 격자, 첫 칸이 점선 "사진 추가", 사진마다 오른쪽 위 X 로 지우기.
  **순서 바꾸기**: 사진마다 번호와 아래 ‹ › 로 한 칸씩 옮긴다 (폰에서 끌어 놓기는 스크롤과 헷갈리고 손가락에 가려서).
  바꾸는 동안은 화면에서만 바뀌고 "순서 저장" 때 `reorderPhotos(ids)` 로 한 번에 보낸다, "취소" 하면 그대로. 1번이 하객 갤러리를 열면 가장 먼저 보인다.
- **하객**: 카드 목록, 상태 배지(정원에 있음 초록, 실패·숨김 빨강), 숨기기/다시 보이기.
- 아이콘은 `src/icons.tsx` 의 선 SVG (하객 화면 `ui/icons.ts` 와 같은 모양 규칙).

---

## 5. 배경 이미지 스크립트 tools/background

Nano Banana 로 만든 식장 그림 2장(상단: 단상 ~ 꽃길, 중간: 꽃길만)을 가공한다. 원본은 `source/top_full.jpg`, `source/middle_full.jpg`.

- 폭이 달라도 **1024px 로 맞춘다** (`WIDTH`). 하객 화면의 배경 좌표(`BACKGROUND_SOURCE_WIDTH`, `WALK_AREA`)가 1024px 기준이라서.
- 중간 그림에서 위아래가 가장 비슷한 두 줄을 찾아 반복 타일로 잘라내고, 경계 64px 을 섞어 이음새를 없앤다.
  반복 구간은 중간 그림의 `LOOP_FROM` 아래(벽·커튼이 끝난 바닥)에서만 고른다. 벽 끝부분이 타일에 들어가면 타일마다 잘린 벽이 반복돼 보였다.
- 상단 그림과 타일을 잇는 위치는 `JOIN_FROM~JOIN_TO` 범위에서 찾는다. 단상의 바닥 반사가 끝나고 꽃길 모양이 타일과 비슷해지는 구간이다.
  **배경 그림을 바꾸면 `out/preview.png` 를 보고 이 범위와 `config.ts` 의 `WALK_AREA`(캐릭터가 걷는 영역)를 다시 잡는다.**
- 결과를 webp 로 바꿔 `apps/guest-web/src/assets/backgrounds/` 에 넣는다. 입장 화면도 같은 상단 그림을 흐리게 깔아 쓴다.

```bash
python tools/background/make_background.py
```

---

## 6. 캐릭터 하나가 정원에 나타나기까지

| # | 어디서 | 무슨 일이 |
|---|---|---|
| 1 | `main.ts` | 배경을 그리고 `getCharacters()` → 완성된 하객들이 걸어 다님 |
| 2 | `createCharacter.ts` | "캐릭터 만들기" → `getMyCharacter()` → `NO_CHARACTER` → 사진 화면 |
| 3 | `photo.ts` → `client.ts` | 사진 축소 후 `createCharacter()` (쿠키 자동 포함) |
| 4 | 만들기 창 | "옷 갈아입는 중..." 칸 하나, 2초마다 `getMyCharacter()` |
| 5 | 만들기 창 | `choosing` → 만들어진 캐릭터를 보며 이름·대사 → `choose()` (실패하면 `failed` → `retry()`) |
| 6 | 정원 | 창이 닫히고 위에서 떨어져 꽃길 가운데에 "입장 대기 중..." (`pending_sprite`) |
| 7 | `app.ts` | `complete` 가 되면 `onChange` 에서 `sync()` → 같은 자리에서 걷기 시작 + 말풍선 |
| 8 | 다른 하객 화면 | 10초 안에 since 폴링으로 받아 정원에 등장 |

백엔드 쪽에서 같은 흐름은 `wedding-backend/docs/ARCHITECTURE.md` 11장에 있다.

---

## 7. 현재 상태

| 항목 | 상태 |
|---|---|
| 청첩장 QR → `https://wedding.cwon.dev` | 완료 (실제 방명록 배포 진행 중, 캐릭터 만들기는 임시 잠금) |
| 하객 화면: 배경, 스크롤, 캐릭터 걷기, 말풍선, 만들기 창 | 동작 (fake 생성기 기준) |
| 실제 AI 캐릭터 | 백엔드 Gemini 연결 후 확인 예정 |
| 실패 이유별 화면, 실패 후 다시 만들기 (5번) | 동작 (브라우저 확인, 실패는 DB 값으로 흉내) |
| 단상 위 신랑·신부 대기 애니메이션 | 동작 (브라우저 확인) |
| 내 캐릭터 드래그 이동 | 미착수 |
| 관리자 화면 | 틀만 |
| 픽셀 폰트, 방명록 목록, 웨딩 갤러리 | 동작 |
| 식전 모드 | 미착수 |

---

## 8. 실행 방법

Node 22.12 이상이 필요하다 (`.nvmrc`: 24.12.0). 이 PC 기본은 Node 14 라 버전을 바꿔서 실행한다.

```bash
nvm use 24.12.0
npm install
npm run dev:guest   # http://localhost:5173 (백엔드가 8080 에 떠 있어야 함)
npm run dev:admin   # http://localhost:5174
```

브라우저 개발자 도구의 휴대폰 화면 모드로 보는 것을 추천한다.

### 배포 (Vercel)

- GitHub 의 main 브랜치에 push 하면 Vercel 이 자동으로 빌드·배포한다. 빌드 방법은 루트의 `vercel.json`.
- Vercel 은 Root Directory 설정 위치에서 명령을 실행하고, 그 위치 기준 `dist` 에서 결과물을 찾는다.
  Vite 는 항상 `apps/guest-web/dist` 에 만들므로, 빌드 명령이 두 경우를 모두 처리한다.
  - Root Directory = 레포 최상위: `apps/guest-web/dist` 가 보이므로 최상위 `dist` 로 복사한다.
  - Root Directory = `apps/guest-web`: 실행 위치 바로 아래 `./dist` 에 이미 있으므로 복사하지 않는다.
  (지금 Vercel 프로젝트는 `apps/guest-web` 으로 설정되어 있다. 처음엔 최상위 기준으로만 짜서 배포가 두 번 실패했다.)
- 환경변수 `VITE_CHARACTER_CREATION=open` 이면 캐릭터 만들기가 열리고, 없으면 "준비 중" 안내만 뜬다. `VITE_KAKAO_MAP_KEY` 는 예식 안내의 카카오 지도.
- 도메인: `wedding.cwon.dev` (Cloudflare DNS 에서 CNAME 으로 Vercel 에 연결, 프록시는 끔).
- **백엔드 연결**: `apps/guest-web/vercel.json` 의 rewrites 가 `/api/*`, `/files/*` 를 Railway 백엔드(`wedding-backend-production-….up.railway.app`)로 넘긴다.
  Vercel 은 Root Directory(`apps/guest-web`) 안의 `vercel.json` 을 읽어서 레포 최상위가 아니라 이 폴더에 둔다. 빌드는 건드리지 않고 rewrites 만 둔다.
  관리자 화면은 같은 레포로 Vercel 프로젝트를 하나 더 만들고(Root Directory `apps/admin-web`) 같은 rewrites 를 `apps/admin-web/vercel.json` 에 둔다.
  브라우저 입장에서는 모든 요청이 같은 주소(`wedding.cwon.dev`)라 기기 쿠키가 막히지 않는다.

---

## 9. 공부 순서와 확인 질문

1. `packages/api/src/types.ts` — 화면이 다루는 데이터 모양
2. `apps/guest-web/src/main.ts` — 전체 조립과 폴링
3. `ui/createCharacter.ts` — 서버 상태로 화면을 고르는 방식
4. `scene/guest.ts` — 게임 루프와 애니메이션

스스로 답해 보기:

- 걷는 속도에 `deltaMS` 를 곱하지 않으면 어떤 폰에서 어떻게 달라지는가?
- 만들기 창을 닫았다가 다시 열면 어떻게 이전 단계로 돌아오는가?
- `credentials: 'include'` 를 빼면 어떤 일이 생기는가?
- 개발 서버 프록시가 없으면 쿠키는 왜 문제가 되는가?

---

## 10. 입장 화면, 메뉴, 하단 버튼, 관리자 화면

**입장 화면 (`ui/intro.ts`)**: 우리 식장 배경을 흐리고 어둡게 깐 위에(`.intro::before`, blur + brightness) 맨 위에 예식 날짜("2027. 04. 10 SAT 10:50", 맨 아래 선물 문구처럼 따로 고정),
신랑·신부(128px 칸. 정원 단상과 같은 대기 애니메이션 시트를 CSS 배경으로 깔고 `COUPLE_FRAME_MS`(160ms) 마다 `background-position` 을 옮김)와 💗 하트, 이름, 입장 버튼.
정원(배경, 하객 목록)을 뒤에서 불러오는 동안 버튼 자리에 빙글 도는 로딩과 문구 하나("꽃길을 마지막으로 다듬고 있어요...")를 두고,
다 되면 "축하하러 들어가기" 버튼으로 바꾼다 (`intro.ready()`). 버튼은 0.7초 동안 일정한 속도로 서서히 나타난다 (예시 방명록과 같은 값, `intro-enter-appear`).
로딩(69px)과 버튼(51px)은 높이가 달라 그대로 바꿔 끼우면 가운데 정렬이 다시 계산돼 신랑·신부가 9px 움직였다 → 높이 72px 로 고정된 칸(`.intro-slot`) 안에서만 바꾼다.
입장하면 아래 버튼 두 개가 0.48초 동안 서서히 나타난다 (예시 방명록과 같은 값). 입장 전에는 투명하게 숨겨 두고, 애니메이션이 끝나면 `is-entering` 을 뗀다. 맨 아래에는 "A gift from Chaewon 💗".
예시 방명록과 너무 같아 보이지 않게 배경, 문구, 아이콘을 우리 식장에 맞게 바꿨다.
버튼과 메뉴는 **투명 유리** 스타일(반투명 어두운 바탕 + 흰 글씨 + 얇은 흰 테두리, `backdrop-filter: blur`): 정원과 캐릭터를 덜 가린다.

**폰 크기 무대 (`#app`)**: 폭 최대 540px. PC 처럼 넓은 화면(600px 이상)에서는 위아래 16px 띄우고 모서리를 28px 둥글게 해 세워 둔 휴대폰처럼 보인다.
입장 화면도 `#app` 안에 `position: absolute` 로 넣어 정원과 같은 크기로 보인다 (예전에는 창 전체를 덮었다).
만들기 창, 예식 안내, 갤러리 같은 대화상자(`.overlay`)도 `#app` 안에 `position: absolute` 로 띄워 무대만 어둡게 덮는다. 창 높이는 무대 높이에 맞춘다(`max-height: 100%`).

**자동 새로고침 (`autoReload.ts`)**: 예시 방명록과 같은 방식. 다른 앱·탭에 5분(`AWAY_RELOAD_MS`) 넘게 있다가 돌아오면 새로고침해서 입장 화면부터 보여 준다
(`visibilitychange` 로 화면을 떠난 시각을 기억했다가 돌아올 때 비교). 화면을 보고만 있는 시간은 세지 않는다.
폰이 메모리를 아끼려고 캔버스 그래픽을 버리면(`webglcontextlost`) 정원이 까맣게 멈추므로 그때도 새로고침한다.
창이 열려 있으면 하지 않는다(입력하던 이름·메시지 보호). 계속 오류가 나는 폰에서 끝없이 새로고침되지 않게
`sessionStorage` 에 시각을 적어 10분에 2번, 직전과 1분 이상 간격일 때만 한다.

**폰트**: 예시 방명록과 같은 **Neo둥근모 Pro** (SIL OFL 1.1). 공식 웹 폰트 키트를 jsDelivr 에서 버전 고정(`@1.020`)으로 불러온다.
PixiJS 캔버스 글자(이름표, 말풍선)는 폰트가 받아진 뒤 그려야 해서 `document.fonts.load()` 를 기다린 다음 정원을 만든다.

**오른쪽 위 메뉴**: ☰ 를 누르면 "📖 방명록 목록", "📷 웨딩 갤러리" 가 세로로 펼쳐진다. 마우스를 올리면 ☰ 는 밝아지고, 항목은 밝아지며 왼쪽으로 3px 움직인다.
**방명록 목록 (`ui/guestList.ts`)**: 열 때마다 `getCharacters()` 로 새로 받아 정원에 나온 하객(이름이 있고 `complete`/`pending_sprite`, 숨김 제외)을 최신순으로 캐릭터·이름·메시지로 보여 준다. 하객 입력은 textContent 로만 넣는다.
**웨딩 갤러리 (`ui/gallery.ts`)**: 예시 방명록과 같은 구성. 목록은 3열 격자, 누르면 크게 보기 — 어두운 무대(#09090b) 위 사진,
위쪽 "3 / 20", 좌우 동그란 화살표(누르는 영역 56px, 보이는 원 36px), 아래 작은 사진 줄(고른 사진만 또렷, 가운데로 자동 스크롤), "목록으로".
세로 사진은 무대를 꽉 채우고(cover) 가로 사진은 전체를 보인다(contain). 손가락으로 40px 넘게 좌우로 밀면 넘어간다 (`touch-action: pan-y`).
넘길 때 창을 다시 그리지 않고 사진·번호·선택 표시만 바꿔서 아래 사진 줄의 스크롤 위치가 유지된다.
열면 바로 첫 번째 사진을 크게 보여 준다 (격자는 "목록으로").
**넘기기 = 띠 밀기** (예시 방명록과 같은 방식): 사진마다 칸(`.gallery-slide`, `left: i × 100%`)을 두고 사진들을 가로로 이은 띠(`.gallery-track`)를
`translate3d(-index × 100%)` 로 민다. 320ms `cubic-bezier(0.22, 0.61, 0.36, 1)` (처음 빠르고 끝에서 천천히).
손가락으로 끄는 동안은 transition 을 꺼서 띠가 손가락에 붙어 오고, 40px 넘게 끌었으면 다음 사진, 아니면 제자리로 미끄러져 돌아간다. 처음·마지막에서 바깥으로 끌면 1/3 만 따라온다.
사진마다 자기 칸이 있어서 cover/contain 이 칸마다 정해지고, 지금·양옆 사진만 받아 두어 화면에 들어올 때 크기가 튀지 않는다.
(이전에는 img 하나의 src 를 바꿔서 받는 동안 예전 사진과 섞이고 맞춤 방식이 늦게 바뀌었다.)

**창 공통 틀 (`dom.ts` 의 `fillPanel`)**: 만들기 창, 예식 안내, 갤러리, 방명록 목록이 모두 같은 틀을 쓴다 — 오른쪽 위 닫기(SVG),
위에 고정된 제목(h2, 20px 굵게), 스크롤되는 본문(`.panel-body`). 첫 번째 내용이 h2 면 제목으로 빼고, 없으면(불러오는 중) 닫기 버튼 아래부터 본문.
색은 예시 방명록과 같은 체계를 `:root` 변수로 둔다: 창 바탕 `--panel-bg`, 선 `--panel-border`(흰색 0.12), 흐린 글씨 `--muted`(0.55)·`--soft`(0.78), 카드 바탕 `--panel-fill`(0.04)·`--panel-fill-strong`(0.07).
그래서 창 안의 입력칸, 후보 칸, 방명록 카드, 보조 버튼도 같은 색으로 맞춰진다.

**예식 안내 창 (`ui/weddingInfo.ts`)**: 예시 방명록의 예식 정보 창과 같은 간격 — 섹션 위아래 20px, 섹션 제목 12px 흐린 흰색, 섹션 사이 구분선.
**지도를 누르면 카카오맵**: 지도 위를 투명 링크(`.info-map-link`)가 덮고 있어 누르면 새 창으로 카카오맵이 열린다 (오른쪽 아래 "카카오맵에서 보기 ›" 표시).
링크는 카카오 공식 "URL 로 지도 열기" 형식 — 좌표를 받기 전에는 주소 검색(`/link/search/주소`), 받은 뒤에는 장소 핀(`/link/map/이름,위도,경도`).
폰에서는 카카오맵 모바일 웹이 열리고 앱이 있으면 앱으로 열 수 있다. 미리보기 지도는 끌기·확대를 꺼서 누르기와 헷갈리지 않게 했다. 지도는 창이 열리는 애니메이션(95% 크기) 도중에 만들어져 그 작은 폭으로 가운데를 잡아 핀이 왼쪽으로 치우쳤다 → 애니메이션 뒤와 크기가 바뀔 때 `relayout()` + `setCenter()` 로 다시 가운데. 지도를 못 그리면 지도 칸째로 빠지고 주소·복사 버튼은 남는다.
아이콘(복사, 지하철, 버스, 주차, 닫기)은 이모지 대신 `ui/icons.ts` 의 선 SVG — 이모지는 기기마다 모양이 달라서. 색은 `currentColor` 라 CSS 글자색을 따른다.
복사 버튼을 누르면 잠깐 체크 아이콘(연두)으로 바뀐다 (`copyText`). 계좌 카드는 `details/summary` 에 CSS 꺾쇠(테두리 두 변 + 회전).
대화상자 안 스크롤바는 `color-scheme: dark` + 표준 `scrollbar-width: thin` / `scrollbar-color`(사파리는 `::-webkit-scrollbar`)로 얇고 흐리게 했다 (기본 밝은 막대가 어두운 창에서 튀었다).
대화상자 바깥(`.overlay`)은 `grid-template: minmax(0, 1fr) / minmax(0, 1fr)` 로 칸 크기를 고정해야 창의 `max-height: 100%` 가 먹는다 (안 그러면 창이 무대 밖으로 넘쳤다).

**창 열림 애니메이션**: 모든 창(`.panel`)이 열릴 때 0.25초 동안 투명·95% 크기·10px 아래에서 제자리로 (`panel-in`, 예시 방명록과 같은 값). 닫을 때는 바로 사라진다 (예시도 같음).
창이 열려 있는 동안 위 메뉴는 위로, 아래 버튼 두 개는 아래로 0.7초에 걸쳐 빠져나가 숨고, 닫으면 다시 내려오고 올라온다 (예시 방명록과 같은 값).
`dom.ts` 의 `watchOverlays` 가 `.overlay` 의 hidden 변화를 MutationObserver 로 지켜보다가 하나라도 열려 있으면 `#app` 에 `has-overlay` 를 붙인다
(창을 여닫는 곳이 여러 군데라 각각 부르지 않고 한곳에서). 숨을 때는 움직임이 끝난 뒤 `visibility: hidden` 이 되도록 visibility 전환을 0.7초 늦춘다.

**캐릭터 만들기 임시 잠금**: 캐릭터 생성이 개발 중이라 먼저 배포할 때는 "🎨 내 캐릭터 만들기" 를 눌러도 창 대신
"캐릭터 만들기는 아직 준비 중이에요!" 안내(`ui/toast.ts`, 하단 버튼 위에 2.2초)만 뜬다. 환경변수 `VITE_CHARACTER_CREATION=open` 이면 원래대로 창이 열린다
(로컬은 `.env.local`, 배포는 Vercel 환경변수 — 코드 수정 없이 켤 수 있게). 안내를 연달아 눌러도 겹치지 않고 시간만 늘어난다.

**하단 버튼**: 마우스를 올리면 바탕이 살짝 밝아지고 테두리가 또렷해진다 (`@media (hover: hover)`: 터치 기기는 hover 가 눌린 채 남아서 제외). "🎨 내 캐릭터 만들기"(만들기 창), "💒 예식 안내". 예식 안내는 일시(한국 시간), 장소·주소 복사,
카카오 지도(`VITE_KAKAO_MAP_KEY` 가 있을 때만 SDK 를 불러와 주소 → 좌표 → 마커), 오시는 길, 접히는 계좌 목록(`details`)과 복사 버튼.

**관리자 화면 (`admin-web`)**: 서버의 `ADMIN_TOKEN`(로컬은 `.env`, 운영은 Railway 변수)을 입력해 들어간다 (이 브라우저에 기억, 401 이면 다시 입력).
현황(캐릭터 수/200), 예식 정보 입력(신랑·신부 말풍선 멘트 각 1개, 100자 포함), **하객 캐릭터**(숨긴 것 포함 최신순, 숨기기 / 다시 보이기 — 하객 화면은 10초 안에 반영), 웨딩 갤러리(긴 변 1600px JPEG 로 줄여 올림, 최대 20장). 개발 서버는 `/api`, `/files` 를 8080 으로 프록시한다.
