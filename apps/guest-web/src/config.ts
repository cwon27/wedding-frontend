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

/** 걷기 시트 한 칸을 보여 주는 시간. 12칸이 한 번 걷는 동작 (150ms × 12 = 1.8초). 110ms 는 다리가 너무 바빠 보였다 */
export const WALK_FRAME_MS = 150

/** 걷기 시트 앞쪽의 정지 칸 수 (맨 앞 1칸만 정지 그림, 나머지 11칸은 모두 걷는 그림). 걷기 한 바퀴가 끝나 여기로 오면 이동도 멈춘다 */
export const WALK_STILL_FRAMES = 1
/** 한 걸음 바퀴마다 정지 그림으로 서 있는 시간 (이 사이에서 무작위) */
export const WALK_PAUSE_MS = { min: 1000, max: 2000 }

/**
 * 새 캐릭터가 "입장 대기" 로 정원에 나타날 때 위에서 떨어지는 연출.
 * 높이는 배경 원본 px, 떨어지는 시간 동안 점점 빨라지고(중력처럼), 닿으면 잠깐 납작해졌다 돌아온다.
 */
export const DROP = { height: 320, fallMs: 650, landMs: 220, squash: 0.78 }

/** 새 하객 캐릭터를 확인하는 간격 */
export const SYNC_INTERVAL_MS = 10_000

/** 캐릭터 만들기 화면에서 진행 상태를 확인하는 간격 */
export const MY_CHARACTER_POLL_MS = 2_000

/**
 * 단상 위 신랑·신부가 서는 자리 (배경 원본 좌표, 발 위치).
 * 가운데 꽃 장식을 사이에 두고 왼쪽 신랑, 오른쪽 신부. 하객은 단상 아래(WALK_AREA.top)로만 다녀서 겹치지 않는다.
 */
// 이름표가 16px 고정이라 가장 좁은 폰(375px, 배율 0.37)에서도 "문형준" "김채송" 이 겹치지 않는 간격 (±80)
export const COUPLE_SPOTS = { groom: { x: 432, y: 625 }, bride: { x: 592, y: 625 } }

/**
 * "입장 대기 중" 캐릭터가 서는(떨어지는) 자리: 꽃길 한가운데, 폰 첫 화면의 세로 가운데쯤 (배경 원본 좌표, 발 위치).
 * 예전엔 단상 바로 아래(y 700~760)라 신랑·신부 이름표와 말풍선을 가렸다. 여러 명이 겹치지 않게 ±spread 안에서 무작위.
 */
export const WAITING_SPOT = { x: 512, y: 1100, spreadX: 40, spreadY: 40 }

/** 신랑·신부 대기 애니메이션 한 프레임 길이. 120ms 는 바쁘고 200ms 는 느려서 그 사이 (12프레임 한 바퀴 = 1.92초) */
export const COUPLE_FRAME_MS = 160


/** 신랑·신부 말풍선: 한 번 떠 있는 시간과, 다음 사람이 말하기 전 쉬는 시간. 두 사람이 번갈아 말해 겹치지 않는다 */
export const COUPLE_BUBBLE_MS = 4000
export const COUPLE_BUBBLE_GAP_MS = 1500
/** 입장하고 이만큼 지나서 신랑이 처음 말한다 */
export const COUPLE_FIRST_TALK_MS = 1500

/** 캔버스 글자(이름표, 말풍선) 폰트. 화면 전체와 같은 픽셀 폰트 (index.html 에서 불러온다) */
export const FONT = ['NeoDunggeunmo Pro', 'sans-serif']

/** 다른 앱·탭에 이만큼 넘게 있다가 돌아오면 새로고침해서 입장 화면부터 (예시 방명록과 같은 5분) */
export const AWAY_RELOAD_MS = 5 * 60 * 1000

/**
 * 캐릭터 화면 크기(무대 폭 × CHARACTER_SIZE_RATIO)가 이 이상이면 넓은 화면(PC) — 80 ≈ 무대 470px.
 * 폰(폭 430px 안팎까지)에서는 말풍선과 이름표를 작게, PC 에서는 크게 그린다
 */
export const WIDE_CHARACTER_SIZE = 80
export const isWideStage = (characterSize: number) => characterSize >= WIDE_CHARACTER_SIZE

/**
 * 폰에서 캐릭터(신랑·신부와 하객 모두)를 기준 크기보다 이만큼 크게 그린다. 말풍선 글자·여백도 같은 비율로.
 * 처음엔 신랑·신부만 키웠는데, 하객 그림체를 신랑 몸통에 맞추고 나니 하객만 작아 보여서 모두 같게 했다.
 * PC(넓은 무대)는 이미 충분히 커서 그대로 둔다. 이름표는 고정 크기라 키우지 않는다
 */
export const PHONE_CHARACTER_SCALE = 1.25

/** 캐릭터 그림을 그릴 크기. size(화면 폭 × CHARACTER_SIZE_RATIO)는 폰/PC 구분과 이름표 크기에 그대로 쓴다 */
export const characterBodySize = (size: number) => (isWideStage(size) ? size : Math.round(size * PHONE_CHARACTER_SCALE))
/** 말풍선 글자·여백 배율 (characterBodySize 와 같은 비율) */
export const bubbleZoom = (size: number) => (isWideStage(size) ? 1 : PHONE_CHARACTER_SCALE)
