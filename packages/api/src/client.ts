import type { CharacterSyncResponse } from './types'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/**
 * 백엔드 API 클라이언트.
 * 기기 ID 쿠키가 함께 전송되도록 credentials: 'include' 를 쓴다.
 */
export function createApiClient(baseUrl: string) {
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${baseUrl}${path}`, { credentials: 'include', ...init })
    if (!res.ok) throw new ApiError(res.status, await res.text())
    return res.json() as Promise<T>
  }

  return {
    /** since 를 넘기면 그 이후 바뀐 캐릭터만 받는다 */
    getCharacters(since?: string) {
      const query = since ? `?since=${encodeURIComponent(since)}` : ''
      return request<CharacterSyncResponse>(`/api/characters${query}`)
    },
  }
}

export type ApiClient = ReturnType<typeof createApiClient>
