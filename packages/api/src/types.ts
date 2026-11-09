/** 캐릭터 생성 진행 상태 (백엔드 대기열 상태와 같음) */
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

export interface Character {
  id: string
  name: string
  dialogue: string
  status: CharacterStatus
  imageUrl: string | null // 정지 이미지 (선택한 후보)
  sprite: SpriteSheet | null
  createdAt: string
}

/** 바뀐 캐릭터만 받아오는 폴링 응답 */
export interface CharacterSyncResponse {
  characters: Character[]
  syncCursor: string // 다음 요청에 since 로 넘김
}
