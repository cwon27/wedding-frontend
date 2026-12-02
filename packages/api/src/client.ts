import type { CharacterSyncResponse, MyCharacter, Preset, PresetId } from './types'

/** 백엔드 오류. code 로 분기하고 message 는 화면에 그대로 보여줘도 된다 */
export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

/**
 * 백엔드 API 클라이언트.
 * 기기 ID 쿠키가 함께 전송되도록 credentials: 'include' 를 쓴다.
 * baseUrl 이 '' 이면 같은 주소로 요청한다 (개발: Vite 프록시, 배포: Vercel rewrites 로 백엔드에 연결).
 */
export function createApiClient(baseUrl = '') {
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${baseUrl}${path}`, { credentials: 'include', ...init })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      throw new ApiError(res.status, body?.code ?? 'UNKNOWN', body?.message ?? '잠시 후 다시 시도해 주세요.')
    }
    return res.json() as Promise<T>
  }

  const sendJson = <T>(method: 'POST' | 'PUT', path: string, body?: unknown) =>
    request<T>(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  return {
    /** since 를 넘기면 그 이후 바뀐 캐릭터만 받는다 */
    getCharacters(since?: string | null) {
      const query = since ? `?since=${encodeURIComponent(since)}` : ''
      return request<CharacterSyncResponse>(`/api/characters${query}`)
    },

    createCharacter(input: { name: string; dialogue: string; photo: Blob }) {
      const form = new FormData()
      form.append('name', input.name)
      form.append('dialogue', input.dialogue)
      form.append('photo', input.photo, 'photo.jpg')
      return request<MyCharacter>('/api/characters', { method: 'POST', body: form })
    },

    /** 이 기기에서 만든 캐릭터. 없으면 ApiError(code: NO_CHARACTER) */
    getMyCharacter() {
      return request<MyCharacter>('/api/characters/me')
    },

    /** 사진 대신 고를 수 있는 기본 캐릭터 목록 */
    getPresets() {
      return request<Preset[]>('/api/characters/presets')
    },

    /** 사진 없이 기본 캐릭터로 입장 (AI 없이 바로 완료). 사진과 같은 주소이고 JSON 본문으로 구분된다 */
    createPresetCharacter(input: { name: string; dialogue: string; preset: PresetId }) {
      return sendJson<MyCharacter>('POST', '/api/characters', input)
    },

    /** AI 생성에 실패했을 때 기본 캐릭터로 입장 */
    replaceFailedWithPreset(preset: PresetId) {
      return sendJson<MyCharacter>('PUT', '/api/characters/me/preset', { preset })
    },

    /** 실패한 뒤 다시 만들기. photo 를 주면 그 사진으로 처음부터, 없으면 남은 사진으로 빠진 부분만 */
    retry(photo?: Blob) {
      const form = new FormData()
      if (photo) form.append('photo', photo, 'photo.jpg')
      return request<MyCharacter>('/api/characters/me/retry', { method: 'POST', body: form })
    },

    choose(candidateId: number) {
      return sendJson<MyCharacter>('POST', '/api/characters/me/choose', { candidateId })
    },
  }
}

export type ApiClient = ReturnType<typeof createApiClient>
