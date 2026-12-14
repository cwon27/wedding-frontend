/** 배경 원본 이미지 폭(px). 화면 폭에 맞춰 이 비율로 축소해서 그린다 */
export const BACKGROUND_SOURCE_WIDTH = 1024

/** 하객 수와 상관없이 최소로 이어 붙일 반복 타일 수 */
export const MIN_BACKGROUND_REPEATS = 2

/**
 * 하객 밀도: 배경 중간 그림(tools/background/source/middle_full.jpg) 한 장 높이(배경 원본 좌표 1835px, 폰 한 화면쯤)에 25명.
 * 하객이 늘면 바닥 반복 타일을 더 이어 붙여 걸을 길이를 이만큼 확보한다 (backgroundRepeats).
 * 예전에는 반복 타일(498px) 1장에 60명이라 200명이면 한 화면에 140명 넘게 몰렸다.
 */
export const GUESTS_PER_SCREEN = 25
export const SCREEN_SOURCE_HEIGHT = 1835

/** 하객 걷기 시트를 동시에 몇 장씩 받을지. 한꺼번에 받으면 모두 늦게 나타나고 그래픽 메모리 올리기도 한 번에 몰려 끊긴다 */
export const IMAGE_LOAD_CONCURRENCY = 6

/**
 * 하객 말풍선: 정원 전체에서 한 번에 max 명까지, showMs 동안. 자리가 나면 gapMs 쉬었다가 화면 안 하객 중 무작위로 다음 사람.
 * 예전에는 하객마다 10~30초에 한 번씩 저절로 말해서 200명이면 말풍선이 열 개 넘게 겹쳤다. 첫 말풍선은 입장하고 firstMs 뒤
 */
export const GUEST_TALK = { max: 2, showMs: 4000, gapMs: { min: 1200, max: 3000 }, firstMs: 3000 }

/**
 * 캐릭터가 걸어 다닐 수 있는 영역 (배경 원본 좌표, px). 좌우는 벽 안쪽, 아래쪽 끝은 배경 높이에 따라 정해진다.
 * top 은 최소값이다 — 실제 위쪽 끝은 app.ts 의 limits() 가 신랑·신부를 하객 몸이 가리지 않게 화면마다 더 아래로 잡는다 (폰 375px 에서 914).
 * 그보다 조금 아래(talkTop, 폰 1105)까지는 말풍선이 신랑·신부에 닿아서 그 띠의 하객은 말하지 않는다.
 */
export const WALK_AREA = { left: 130, right: 895, top: 700, bottomMargin: 60 }

/** 캐릭터 한 프레임을 화면 폭의 몇 % 크기로 그릴지 */
export const CHARACTER_SIZE_RATIO = 0.17

/**
 * 신랑·신부 바로 아래에서만 다니는 특별한 하객 (캐릭터 id). 끌어도 이 띠 밖으로 나가지 않는다.
 * - depth: 걷는 영역 맨 위부터 이만큼(배경 원본 px)이 그 하객의 구역. 다른 하객도 이 띠에 들어올 수 있다
 * - talkGap: 메시지가 다른 하객의 상한(50자)보다 길어 말풍선이 더 높은 만큼, 이만큼 더 아래에서만 말한다 (신랑·신부를 가리지 않게)
 */
export const FRONT_ROW_GUESTS: Record<string, { depth: number; talkGap: number }> = {
  '7e263038-b321-4a93-86c2-ab53af397da8': { depth: 420, talkGap: 90 }, // 김채원 (72자 메시지)
}

/**
 * 하객이 다음 목적지를 고르는 범위: 지금 자리에서 가로 ±x, 세로 ±y 안 (배경 원본 px, 걷는 영역 밖은 잘라 냄).
 * 세로 400px 은 폰 화면의 약 1/5, 걸어서 6초 남짓. 정원 전체에서 고르면 긴 정원에서 한 방향으로만 걸었다
 */
export const WANDER = { x: 350, y: 400 }

/**
 * 하객끼리 떨어져 있으려는 거리 (배경 원본 px, 발 위치 기준 타원의 가로·세로 반지름). 이 타원 안에 다른 하객이 있으면 "겹쳤다" 로 본다.
 * - 처음 자리, 다음 목적지를 고를 때 후보 몇 군데 중 이웃과 가장 먼 곳을 고른다
 * - 서 있는데 누가 이 안에 있으면 쉬는 시간을 줄이고 덜 붐비는 쪽으로 걸어간다
 * 폰(375px)에서 하객 몸은 배경 원본 약 가로 110 x 세로 230px. 늘리면 더 띄엄띄엄, 줄이면 더 모여 선다.
 * 너무 크게 잡으면(200명이면 한 화면에 25명) 자리가 모자라 계속 돌아다닌다 — x 140, y 120 이 넘지 않게
 */
export const GUEST_SPACING = { x: 95, y: 85 }
/** 다음 자리를 고를 때 비교해 보는 후보 수. 많을수록 잘 흩어지지만 덜 자연스럽다(늘 빈 곳만 감) */
export const SPACING_CANDIDATES = 6

/** 하객을 끌어다 놓은 뒤 그 자리에 서 있는 시간 (이 사이에서 무작위). 그 뒤 그 자리에서 다시 걷는다 */
export const DROP_PAUSE_MS = { min: 2000, max: 3000 }
/** 끌다가 손가락이 화면 위·아래 가장자리에서 이만큼(화면 px) 안이면 정원을 그쪽으로 스크롤한다. speed 는 화면 px / 초 */
export const DRAG_EDGE_SCROLL = { zone: 70, speed: 500 }
/** 이만큼(화면 px) 넘게 움직여야 끌기로 본다. 그보다 적으면 탭 (말풍선) */
export const DRAG_THRESHOLD = 8
/** 방명록 목록에서 하객을 눌러 찾아갔을 때 그 하객이 멈춰 말하는 시간 */
export const FOCUS_HOLD_MS = 5000

/** 걷는 속도 (배경 원본 좌표 px / 초) */
export const WALK_SPEED = 70

/** 걷기 시트 한 칸을 보여 주는 시간. 12칸이 한 번 걷는 동작 (150ms × 12 = 1.8초). 110ms 는 다리가 너무 바빠 보였다 */
export const WALK_FRAME_MS = 150

/** 걷기 시트 앞쪽의 정지 칸 수 (맨 앞 1칸만 정지 그림, 나머지 11칸은 모두 걷는 그림). 걷기 한 바퀴가 끝나 여기로 오면 이동도 멈춘다 */
export const WALK_STILL_FRAMES = 1
/** 한 걸음 바퀴마다 정지 그림으로 서 있는 시간 (이 사이에서 무작위) */
export const WALK_PAUSE_MS = { min: 1000, max: 2000 }

/**
 * 하객이 정원에 나타나는 연출.
 * - 정원을 보는 동안 새로 온 하객(새로 만든 캐릭터의 "입장 대기", 다른 하객이 방금 만든 캐릭터): height(배경 원본 px) 위에서 dropMs 동안 스르륵 내려오며 투명 → 불투명
 * - 원래 있던 하객(처음 들어올 때, 스크롤해서 다시 그릴 때): 제자리에서 fadeMs 동안 페이드인만
 * 모든 하객을 떨어뜨렸더니 처음 들어올 때·스크롤할 때 수십 명이 한꺼번에 떨어져 어수선했다. 떨어지는 장면은 "누가 입장했다" 는 뜻으로만 쓴다
 */
export const APPEAR = { height: 140, dropMs: 900, fadeMs: 400 }

/** 말풍선과 화면 가장자리 사이에 둘 여백 (화면 px). 가장자리 캐릭터의 말풍선은 몸통을 이만큼 안쪽으로 민다 (말꼬리는 머리 위 그대로) */
export const BUBBLE_EDGE_MARGIN = 6

/** 이만큼(화면 높이 배수) 넘게 내려가면 "맨 위로" 버튼이 나타난다 */
export const TOP_BUTTON_AFTER_SCREENS = 0.5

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
