/** 캐릭터 생성 진행 상태 (백엔드 CharacterStatus 와 같음) */
export type CharacterStatus =
  | 'pending_candidates' // 후보 4개 생성 대기/진행 중
  | 'choosing' //           후보 중 선택 대기
  | 'pending_sprite' //     걷기 스프라이트시트 생성 대기/진행 중
  | 'complete'
  | 'failed'

/** 스프라이트시트 한 장에 프레임이 어떻게 배치됐는지 */
export interface SpriteSheet {
  url: string
  columns: number // 걷기 프레임 수 (4)
  rows: number //    방향 수 (3: 앞, 옆, 뒤)
}

/** 하객 화면에 보이는 캐릭터 */
export interface Character {
  id: string
  name: string | null //     후보를 고를 때 입력한다. 그 전에는 null (정원에는 고른 캐릭터만 나온다)
  dialogue: string | null
  status: CharacterStatus
  imageUrl: string | null // 정지 이미지 (선택한 후보)
  sprite: SpriteSheet | null
  deleted: boolean // 관리자가 삭제했거나 보관 기간(2027-05-01)이 끝난 포트폴리오 비동의 캐릭터. 하객 화면 목록에서는 name·dialogue·imageUrl·sprite 가 null 로 온다 (정원에서 빼라는 표시)
  createdAt: string
}

/** 바뀐 캐릭터만 받아오는 폴링 응답 */
export interface CharacterSyncResponse {
  characters: Character[]
  syncCursor: string | null // 다음 요청에 since 로 넘김
}

export interface Candidate {
  id: number
  url: string
}

/** 캐릭터 만들기 화면용: 이 기기에서 만든 내 캐릭터 */
export interface MyCharacter {
  id: string
  name: string | null // 후보를 고를 때 입력한다
  dialogue: string | null
  status: CharacterStatus
  candidates: Candidate[] // 다 만들면(choosing) 1개. 서버가 캐릭터를 1장만 만든다
  queuePosition: number | null // 대기 n번째, 생성 중이면 0
  imageUrl: string | null
  sprite: SpriteSheet | null
  failureReason: FailureReason | null // status 가 failed 일 때만
  retriesLeft: number //                 실패 후 다시 만들 수 있는 남은 횟수
  deleted: boolean //                    관리자가 삭제함 (정원에서 내려짐)
  hasPhoto: boolean //                   다시 쓸 원본 사진이 남아 있는지 (실패 후 1시간이 지나면 지워진다)
}

/**
 * 실패 이유 (백엔드 FailureReason 과 같음)
 * - photo_rejected: AI 가 사진을 거절. 다른 사진이 필요하다
 * - service_error : 시간 초과, AI 서버 오류 등. 같은 사진으로 다시 시도할 수 있다
 * - ai_unavailable: AI 를 지금 쓸 수 없다 (크레딧 소진, API 키 문제). 하객 잘못이 아니라 다시 만들기 횟수를 깎지 않고, 다 썼어도 다시 시도할 수 있다
 */
export type FailureReason = 'photo_rejected' | 'service_error' | 'ai_unavailable'

/** 계좌 하나 (예식 정보 "마음 전하실 곳") */
export interface Account {
  holder: string // 예: 신랑 문형준
  bank: string
  number: string
}

/** 예식 정보. 관리자 화면에서 입력하고 하객 화면 "예식 정보" 에 보인다 (백엔드 GuestbookInfo 와 같은 모양) */
export interface GuestbookInfo {
  groomName: string
  brideName: string
  weddingAt: string | null // ISO 8601 (예: 2027-04-10T10:50:00+09:00)
  venueName: string | null
  venueAddress: string | null
  transitSubway: string | null
  transitBus: string | null
  transitParking: string | null
  groomAccounts: Account[]
  brideAccounts: Account[]
  /** 정원 단상 위 말풍선에 기본 멘트와 번갈아 나오는 멘트 (각 1개, 없으면 null). 최대 COUPLE_MESSAGE_MAX_LENGTH 자 */
  groomMessage: string | null
  brideMessage: string | null
}

/** 신랑·신부 말풍선 멘트 최대 글자 수 (백엔드 GuestbookService.MAX_COUPLE_MESSAGE_LENGTH 와 같게) */
export const COUPLE_MESSAGE_MAX_LENGTH = 100

/**
 * 하객 캐릭터 이름·축하 메시지 최대 글자 수 (백엔드 CharacterService.MAX_NAME_LENGTH / MAX_DIALOGUE_LENGTH 와 같게).
 * 앞뒤 공백을 뺀 글자 수. 이름표와 말풍선에 한 줄 안팎으로 들어가는 길이다
 */
export const CHARACTER_NAME_MAX_LENGTH = 10
export const CHARACTER_DIALOGUE_MAX_LENGTH = 50

/**
 * 예식 정보 입력칸 최대 글자 수 = DB 컬럼 크기 (wedding-backend db/migration V1·V7·V8).
 * 관리자 화면이 입력칸에 maxLength 로 걸어서 DB 보다 긴 값이 저장되다 실패하는 일을 막는다.
 * 계좌는 jsonb 한 칸이라 DB 제한이 없어서 실제 값보다 넉넉한 상한을 정했다.
 * PostgreSQL varchar(n) 은 바이트가 아니라 글자 수라 한글도 n 자까지 들어간다
 */
export const GUESTBOOK_INFO_MAX_LENGTH = {
  groomName: 30, // varchar(30)
  brideName: 30, // varchar(30)
  venueName: 100, // varchar(100)
  venueAddress: 200, // varchar(200)
  transitSubway: 200, // varchar(200)
  transitBus: 200, // varchar(200)
  transitParking: 200, // varchar(200)
  groomMessage: COUPLE_MESSAGE_MAX_LENGTH, // varchar(100)
  brideMessage: COUPLE_MESSAGE_MAX_LENGTH, // varchar(100)
  accountHolder: 30, // jsonb (예: "신랑 아버지 문OO")
  accountBank: 20, // jsonb (예: "카카오뱅크")
  accountNumber: 30, // jsonb (하이픈 포함)
} as const

/** 관리자가 멘트를 넣지 않아도 항상 나오는 기본 멘트. 신랑을 누르면 방명록 목록, 신부를 누르면 웨딩 갤러리 */
export const COUPLE_DEFAULT_MESSAGES = {
  groom: '저를 누르시면 방명록을 볼 수 있어요!',
  bride: '저를 누르시면 사진을 볼 수 있어요!',
} as const

/** 웨딩 갤러리 사진 */
export interface GalleryPhoto {
  id: number
  url: string
}

/** 걷기 시트 자동 검사에서 걸린 점 (서버의 SheetIssue): 얼굴 크기가 다름 / 옷 색이 사라짐 / 몸에 구멍 / 다리가 정한 포즈와 다름 */
export type SheetIssue = 'face_size' | 'clothes_color' | 'holes' | 'leg_pose'

/** 관리자 화면의 하객 캐릭터. 하객용 목록에는 없는 값을 더 준다 */
export interface AdminCharacter extends Character {
  portfolioConsent: boolean // 포트폴리오 활용에 동의했는지
  spriteIssues: SheetIssue[] // 비어 있지 않으면 "확인 필요"
}

/** 관리자 현황 */
export interface AdminStatus {
  /** 하객 수 (삭제한 캐릭터는 빼고) */
  characterCount: number
  maxCharacters: number
  galleryCount: number
  maxGalleryPhotos: number
  /** AI 를 쓸 수 없는 상태(크레딧 소진, API 키 문제)면 안내 문구와 처음 알게 된 시각, 아니면 null. 생성이 한 번 성공하면 사라진다 */
  aiProblem: { message: string; since: string } | null
}
