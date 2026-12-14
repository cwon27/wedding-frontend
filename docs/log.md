---
type: Log
---

# Log

<!-- 최신 날짜가 위. 한 줄에 무엇을, 어느 문서에, 근거가 무엇인지. -->

## 2026-12-14

* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 8장 — GitHub Actions CI (push·PR 마다 빌드·타입 검사·관리자 린트). 근거: 사용자 요청.

## 2026-12-11

* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 4장 — 관리자 하객 화면에 "만드는 중" 탭. 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 정해진 하객은 신랑·신부 바로 아래 띠에서만 걷기(`FRONT_ROW_GUESTS`). 근거: 사용자 요청, 운영 하객 목록으로 로컬 화면에서 확인.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — 관리자 "확인 필요" 이유에 "다리 모양이 이상해요"(`leg_pose`) 추가. 근거: 백엔드 자동 검사 추가.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·4장 — 가장자리 말풍선 떨림 고침(42번 → 0번), 관리자 하객에 "포트폴리오 동의"·"확인 필요" 표시. 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 4장 — 관리자 하객 화면에 "삭제된 캐릭터" 전환과 완전 삭제. 근거: 사용자 요청, 폰 크기 브라우저에서 확인.

## 2026-12-08

* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 링크 미리보기 이미지(`og.jpg`)를 새 신랑·신부 그림으로 다시 만들고 `og:image?v=3`. 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·6장 — 하객 200명이 다 차면 만들기 창 대신 안내, 만드는 중 문구 "옷 갈아입는 중..." → "캐릭터로 변신 중...". 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 방명록 목록 창 최소 높이 610px(하객 5명 기준). 근거: 사용자 요청, 검색 1명·0명에서도 610px 확인.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·7·10장 — 하객 끌어다 놓기(놓으면 2~3초 서 있다가 다시 걷기, 가장자리 스크롤, 누르는 영역은 몸만), 하객끼리 겹치지 않게(`GUEST_SPACING`, 덜 붐비는 곳 고르기 + 겹치면 걸어서 비키기), 방명록 목록 검색(부분 일치, 치는 대로)·누르면 그 하객에게 가서 멈춤+말풍선. 근거: 사용자 요청, 예시 방명록 동작 확인, 로컬 브라우저 확인.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 신랑·신부 새 그림체와 대기 애니메이션(신부 부케 향기, 신랑 손 흔들기), `idle.py` 로 만드는 방법. 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 사이트 아이콘(파비콘 4종, 하객·관리자)도 같은 도트 하트로. 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 입장 화면 하트를 13x12 도트 그림으로 (`tools/heart/make_heart.py`, 3배 최근접). 근거: 사용자 요청.

## 2026-12-07

* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·10장 — 실패 이유 `ai_unavailable`(다시 시도 가능, 횟수 안 깎임) 안내, 관리자 현황 AI 경고 카드. 근거: 개발 중 실제 크레딧 소진.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·10장 — "맨 위로" 버튼(화면 절반 넘게 내려가면 하단 버튼 위 오른쪽에 스르륵, 누르면 부드럽게 맨 위로). 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 떨어지는 연출은 보는 동안 새로 온 하객만(원래 있던 하객은 제자리 페이드인), 신랑·신부 가림을 몸(`top`)과 말풍선(`talkTop`, 그 띠에선 말 안 함)으로 나눠 맨 위 그림에 하객이 더 서게. 근거: 사용자 요청, 실제 확인.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 하객이 올라올 수 있는 위쪽 끝을 신랑·신부 이름표 + 가장 긴 말풍선 + 하객 키 아래로 (`guestTop`). 근거: 사용자 지적(하객이 신부 이름표를 가림).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 하객 목적지를 정원 전체가 아니라 지금 자리 근처(`WANDER`)에서 고른다 (긴 정원에서 한 방향으로만 걸었다). 근거: 사용자 지적, 실제 측정.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·7장 — 말풍선 잘림은 걷는 범위를 막지 않고 몸통만 화면 안으로 민다(말꼬리는 머리 위). 걷는 범위 제한은 하객이 가운데로 몰려서 되돌림. 근거: 사용자 결정, 실제 확인.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·7장 — 가까운 하객만 그림 올리기(위아래 0.5화면 받기, 1화면 넘으면 내리기), 나타나는 연출을 스르륵(위에서 감속 + 페이드)으로 통일, 말풍선 폭만큼 가장자리를 피해 걷기(검토 중), 3차 측정. 근거: 사용자 요청, 실제 측정.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·7장 — 입장이 그림 로딩을 기다리지 않음(6장씩 뒤에서), 정원 길이를 하객 25명당 중간 그림 한 장 높이로, 하객 말풍선은 한 번에 2명(화면 안 무작위), 2차 측정. 근거: 사용자 요청, 실제 측정.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 7장 — 하객 200명 1차 성능 측정 결과(첫 접속 약 15초·31MB, 그래픽 메모리 약 338MB, 입장 버튼이 그림 로딩을 기다림). 근거: 실제 측정.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — 캐릭터 만들기 잠금이 버튼만 막고, 서버도 `CHARACTER_CREATION` 으로 따로 잠근다(409 `CREATION_CLOSED`). 근거: 사용자 요청.

## 2026-12-04

* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 다시 만들기를 다 썼을 때·삭제된 캐릭터 안내 문구에 "신랑·신부에게 문의해주세요". 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 실패 후 사진이 지워졌으면 처음부터 사진을 다시 고르게, 삭제된 캐릭터 안내 문구 변경. 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 0·3·7장 — 관리자가 삭제한 내 캐릭터를 열면 안내(`renderRemoved`), 현재 상태 표 최신화. 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 4장 — 관리자 삭제는 정원·목록에서만 빠지고 내용은 남음(복구 가능), 동의 문구: 포트폴리오 비동의만 2027-05-01 삭제. 근거: 사용자 정정.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·4·10장 — 관리자 하객 탭 숨기기 → 삭제, 하객 화면은 `deleted` 로 정원·목록에서 뺌, 사진 주의사항에 만 14세 미만 안내, 동의 문구에 삭제 날짜(2027-05-01). 근거: 사용자 결정.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 사진 화면에 동의 체크박스(필수 2, 선택 1, 전체 동의), 자리 다 참 안내를 두 줄로. 근거: 사용자 결정.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 서버 AI 작업 자리가 다 차면(동시 3개) 만들기 창 대신 안내 (`getCapacity`). 근거: 사용자 결정.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 만들기 창 사진 화면에 사진 고르기 주의사항 5가지와 "사진은 만든 직후 삭제" 안내. 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·6장 — 입장 대기 자리를 단상 아래 → 꽃길 가운데(`WAITING_SPOT`)로. 근거: 신랑·신부를 가림(사용자).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 새로 입장 대기하는 캐릭터가 위에서 떨어지며 나타남 (`DROP`: 0.65초 낙하 + 0.22초 납작). 근거: 사용자 요청.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·6장 — 만들기 창: 후보 4장 고르기 → 캐릭터 1장, 만드는 중에는 칸 하나, 다 되면 바로 이름·메시지 입력(뒤로 버튼 없음). 근거: 사용자 요청, 백엔드 `CANDIDATE_COUNT = 1`.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 새 걷기 시트는 0번 칸만 정지 그림 (`WALK_STILL_FRAMES` 2 → 1). 근거: 백엔드가 6포즈를 배치표로 12칸에 놓도록 바뀜.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 걷기 한 바퀴마다 정지 칸에서 1~2초 멈춤 (`WALK_PAUSE_MS`, `WALK_STILL_FRAMES`).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 걷기: 행=방향 대신 한 방향(오른쪽 보기) 12프레임 차례 재생, 왼쪽이면 반전 (`WALK_FRAME_MS` 150ms).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 폰에서 하객도 신랑·신부와 같은 1.25배 (`COUPLE_PHONE_SCALE` → `PHONE_CHARACTER_SCALE`, `characterBodySize`·`bubbleZoom`).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 브라우저가 못 여는 사진은 `PhotoError` 로 안내, 경고 문구 위아래 여백.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 만들기 창 유효성 검사(사진 필수, 이름 10자·메시지 50자, 글자 수 표시, 빨간 테두리), 공유 상한 `CHARACTER_*_MAX_LENGTH`.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md), index — 프로젝트 이름에서 "도트" 를 빼 "웨딩 방명록" 으로 (화면 제목, 링크 미리보기 제목, 관리자 화면 제목).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 예식 시각 10:50 (입장 화면 예시, 링크 미리보기 설명 "오전 10시 50분"). 날짜·시각 자체는 백엔드 V10 이 DB 를 바꾼다.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 링크 미리보기 이미지를 지금 정원(단상 + 신랑·신부)으로 다시 만드는 `tools/og/make_og.py`, `og:image?v=2`, 소개 문구와 후보 대기 문구("옷 갈아입는 중...")에서 "픽셀" 제거.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 폰에서 신랑·신부 1.25배(`COUPLE_PHONE_SCALE`)와 말풍선 `zoom`, 하객·관리자 화면에 `favicon.ico` 추가 (폰 브라우저가 Vite 로고를 보여 줌).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 2·10장 — 기기 ID localStorage 사본, 관리자 하객 캐릭터 숨기기.

## 2026-12-03

* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 8장 — `/api`, `/files` 를 Railway 백엔드로 넘기는 rewrites (apps/guest-web, apps/admin-web 의 vercel.json).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 4장 — 관리자 갤러리 순서 바꾸기 (‹ › 로 한 칸씩, 저장 때 한 번에).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 4장 — 관리자 카드가 바탕과 구분되게 색 층 정리.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 4장 — 예식 정보 입력칸에 DB 크기만큼 최대 글자 수 (화면에는 표시 안 함).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 4장 — 관리자 화면을 폰 기준으로 다시 디자인 (아래 탭, 카드, 붙어 있는 저장 막대, 어두운 색 + 하트 분홍).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md), index — 프로젝트 이름을 "도트 웨딩 방명록" 으로 (예시 사이트 이름 "Pixel Guestbook / 픽셀 방명록" 과 겹치지 않게).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 예식 안내 지도를 누르면 카카오맵(웹/앱)으로, 핀이 지도 가운데 오게.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 폰에서만 말풍선(글자 11px, 여백 축소)과 이름표(13px)를 작게, PC 는 예전 크기 (`isWideStage`).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·7·8장 — "곧 열려요" 페이지 삭제 (comingSoon.ts, .env.coming-soon, dev:soon, VITE_COMING_SOON).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 캐릭터 만들기 임시 잠금(안내 토스트, `VITE_CHARACTER_CREATION`), 신랑·신부 멘트 100자.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 신랑을 누르면 방명록 목록, 신랑 기본 멘트 변경 (사진 찍기 기능은 보류).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 로딩 문구를 하나로, 정원이 준비되면 바로 버튼 (최소 로딩 시간 제거).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3·10장 — 신랑·신부는 입장 2초 뒤부터 말하기, 로딩 문구 3개가 다 나올 때까지 로딩 유지.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 말풍선 최대 폭을 신부 기본 멘트 한 줄 폭으로.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 입장 화면 신랑·신부가 로딩→버튼 때 움직이던 문제(고정 높이 칸), 입장 시 아래 버튼 서서히.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 입장 버튼이 0.7초 서서히 나타나게.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 5분 넘게 떠나 있다 돌아오면·그래픽이 끊기면 자동 새로고침 (`autoReload.ts`).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 말풍선을 흰 바탕·얇은 테두리로 다시 그리고, 글자와 함께 말풍선도 커지게.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 픽셀 말풍선(직접 그린 9-slice 그림) + 한 글자씩 나오기 (`SpeechBubble`, `tools/bubble`).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 창이 열리면 위 메뉴·아래 버튼이 빠져나가고 닫으면 미끄러져 돌아오는 애니메이션.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 창 열림 애니메이션, 갤러리 넘기기를 페이드 대신 띠 밀기(손가락 따라오기)로.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 갤러리를 열면 첫 사진부터, 넘길 때 사진 섞임·크기 튐 수정(미리 받고 decode 후 교체).
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 웨딩 갤러리 크게 보기를 예시 방명록 구성으로 (무대, 화살표, 작은 사진 줄, 스와이프), 예식 안내 가운데 정렬 복구.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 모든 창을 예식 안내와 같은 틀로 (`fillPanel`, 색 변수). 만들기 창의 중복 h() 헬퍼 제거.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 대화상자 스크롤바를 얇고 어둡게.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 예식 안내 창을 예시 방명록 스타일로, 이모지 → SVG 아이콘, 창이 무대 밖으로 넘치던 문제.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 신랑·신부 말풍선(기본 + 관리자 멘트 번갈아, 두 사람 교대), 신부 탭 → 웨딩 갤러리. 10장 — 관리자 멘트 입력.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 입장 화면 날짜를 맨 위로, 이름 18px. 3장 — 이름표 테두리를 반투명 3px 로.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 입장 화면 크기 키움(캐릭터 128px), 메뉴 hover 를 왼쪽 이동으로. 3장 — 이름표 검은 테두리.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 방명록 목록 메뉴, 메뉴·하단 버튼 hover, 입장 화면 덩어리 위로. 3장 — 이름표 16px 고정(`NAME_STYLE`), 신랑·신부 간격.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 대화상자도 폰 무대 안에. 3장 — 신랑·신부 프레임 120ms → 160ms.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 입장 화면 신랑·신부 애니메이션, 폰 크기 무대(540px, PC 에서 둥근 모서리) 안으로 이동, 선물 문구 18px. 3장 — 신랑·신부 자리를 가깝게.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 3장 — 단상 위 신랑·신부 대기 애니메이션(`scene/couple.ts`, `COUPLE_SPOTS`).

## 2026-12-02

* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 10장 — 입장 화면 로딩을 빙글 + 돌아가는 문구로, 맨 아래 선물 문구.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 5장 — 반복 타일을 중간 그림의 바닥 부분(`LOOP_FROM` 아래)에서만 골라 잘린 벽이 반복되던 문제 해결.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) 5장 — 새 식장 배경(조명·위쪽 꽃장식), 배경 도구가 1024px 로 맞추고 연결 범위를 상수로, 걷는 영역을 새 단상에 맞춤.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — 버튼·메뉴를 투명 유리 스타일로, 메뉴 문구 "웨딩 갤러리", 입장 화면 날짜를 조금 위로.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — 입장 화면에 흐린 식장 배경, 날짜에 요일·시간, 버튼·메뉴 문구 변경(축하하러 들어가기, 내 캐릭터 만들기, 예식 안내, 웨딩 사진). 예시 방명록과 차별화.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — 10장 추가: 입장 화면, Neo둥근모 Pro 폰트, 메뉴·웨딩 갤러리, 하단 버튼·예식 정보(카카오 지도), 관리자 화면.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — 만들기 창을 예시 방명록 흐름으로 (사진 → 후보 한 장씩 → 이름·대사 → 정원에서 입장 대기), 정원 대기 모드, 남은 횟수 문구 제거.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — 기본 캐릭터 제거(입력 화면은 사진만, 실패 화면은 다시 시도만), 다시 만들기 5번, `service_error` 안내 문구를 "잠시 후 다시 시도" 로.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — 캐릭터 그림이 192px 로 바뀌어 칸 크기에 따라 `nearest` / `linear` 를 고르고, CSS `pixelated` 제거.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — 실패 화면을 이유별(사진 거절 / 일시적 오류)로 나누고 다시 만들기(2번) 추가, `photoPicker()` 분리, 타입에 `failureReason` · `retriesLeft`.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — `createPresetCharacter` 는 `POST /api/characters`(JSON), `replaceFailedWithPreset` 는 `PUT /me/preset` 으로 바뀜. 브라우저에서 기본 캐릭터 입장과 실패 대체 확인.
* **Create**: [index](index.md), log — claude-template 의 문서 규칙을 이 레포에 맞춰 적용.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — frontmatter(sources) 추가. 만들기 창의 다시 만들기 제거, 기본 캐릭터 선택과 실패 시 기본 캐릭터 대체를 반영.
