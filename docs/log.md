---
type: Log
---

# Log

<!-- 최신 날짜가 위. 한 줄에 무엇을, 어느 문서에, 근거가 무엇인지. -->

## 2026-12-02

* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — 실패 화면을 이유별(사진 거절 / 일시적 오류)로 나누고 다시 만들기(2번) 추가, `photoPicker()` 분리, 타입에 `failureReason` · `retriesLeft`.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — `createPresetCharacter` 는 `POST /api/characters`(JSON), `replaceFailedWithPreset` 는 `PUT /me/preset` 으로 바뀜. 브라우저에서 기본 캐릭터 입장과 실패 대체 확인.
* **Create**: [index](index.md), log — claude-template 의 문서 규칙을 이 레포에 맞춰 적용.
* **Update**: [ARCHITECTURE](ARCHITECTURE.md) — frontmatter(sources) 추가. 만들기 창의 다시 만들기 제거, 기본 캐릭터 선택과 실패 시 기본 캐릭터 대체를 반영.
