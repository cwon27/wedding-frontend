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
  name: string
  dialogue: string
  status: CharacterStatus
  imageUrl: string | null // 정지 이미지 (선택한 후보)
  sprite: SpriteSheet | null
  hidden: boolean // 관리자가 숨김 처리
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
  name: string
  dialogue: string
  status: CharacterStatus
  candidates: Candidate[] // 선택 중일 때만. 보통 4개, AI 가 일부를 거절하면 더 적을 수 있다
  queuePosition: number | null // 대기 n번째, 생성 중이면 0
  imageUrl: string | null
  sprite: SpriteSheet | null
  failureReason: FailureReason | null // status 가 failed 일 때만
  retriesLeft: number //                 실패 후 다시 만들 수 있는 남은 횟수
}

/**
 * 실패 이유 (백엔드 FailureReason 과 같음)
 * - photo_rejected: AI 가 사진을 거절. 다른 사진이 필요하다
 * - service_error : 시간 초과, AI 서버 오류 등. 같은 사진으로 다시 시도할 수 있다
 */
export type FailureReason = 'photo_rejected' | 'service_error'

/** 사진 없이 고르는 기본 캐릭터 */
export type PresetId = 'female' | 'male'

export interface Preset {
  id: PresetId
  label: string // 여자, 남자
  imageUrl: string
}
