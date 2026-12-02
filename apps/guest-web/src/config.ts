/** 배경 원본 이미지 폭(px). 화면 폭에 맞춰 이 비율로 축소해서 그린다 */
export const BACKGROUND_SOURCE_WIDTH = 1024

/** 하객 수와 상관없이 최소로 이어 붙일 반복 타일 수 */
export const MIN_BACKGROUND_REPEATS = 2

/** 반복 타일 1장에 들어갈 하객 수 (하객이 늘면 타일 수를 늘린다) */
export const GUESTS_PER_REPEAT = 60

/**
 * 캐릭터가 걸어 다닐 수 있는 영역 (배경 원본 좌표, px).
 * 위쪽은 단상 아래부터, 좌우는 벽 안쪽. 아래쪽 끝은 배경 높이에 따라 정해진다.
 */
export const WALK_AREA = { left: 130, right: 895, top: 700, bottomMargin: 60 }

/** 캐릭터 한 프레임을 화면 폭의 몇 % 크기로 그릴지 */
export const CHARACTER_SIZE_RATIO = 0.17

/** 걷는 속도 (배경 원본 좌표 px / 초) */
export const WALK_SPEED = 70

/** 새 하객 캐릭터를 확인하는 간격 */
export const SYNC_INTERVAL_MS = 10_000

/** 캐릭터 만들기 화면에서 진행 상태를 확인하는 간격 */
export const MY_CHARACTER_POLL_MS = 2_000
