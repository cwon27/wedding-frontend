import type { AdminCharacter, AdminStatus, CharacterSyncResponse, GalleryPhoto, GuestbookInfo, MyCharacter } from './types'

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

/** 기기 ID 사본을 주고받는 헤더 (백엔드 DeviceIdFilter.HEADER) */
const DEVICE_HEADER = 'X-Device-Id'
/** 기기 ID 사본을 보관하는 localStorage 키 */
const DEVICE_STORAGE_KEY = 'wg_device'

/** localStorage 는 막혀 있을 수 있다 (사파리 개인정보 보호 모드 등). 못 쓰면 쿠키만으로 동작한다 */
function readSavedDeviceId(): string | null {
  try {
    return localStorage.getItem(DEVICE_STORAGE_KEY)
  } catch {
    return null
  }
}

function saveDeviceId(id: string) {
  try {
    localStorage.setItem(DEVICE_STORAGE_KEY, id)
  } catch {
    // 저장 못 해도 쿠키로는 동작한다
  }
}

/**
 * 백엔드 API 클라이언트.
 * 기기 ID 쿠키가 함께 전송되도록 credentials: 'include' 를 쓴다.
 * baseUrl 이 '' 이면 같은 주소로 요청한다 (개발: Vite 프록시, 배포: Vercel rewrites 로 백엔드에 연결).
 *
 * 기기 ID 사본: 서버가 응답 헤더로 알려 준 기기 ID 를 localStorage 에 보관하고, 매 요청에 같은 헤더로 보낸다.
 * 하객이 쿠키만 지운 경우 서버가 이 사본으로 같은 기기 ID 를 되살려서, 캐릭터를 또 만들 수 없게 한다.
 * (쿠키가 있으면 서버는 쿠키를 쓴다. 사이트 데이터를 통째로 지우거나 시크릿 모드면 사본도 없어서 막을 수 없다)
 */
export function createApiClient(baseUrl = '') {
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const headers = new Headers(init?.headers)
    const saved = readSavedDeviceId()
    if (saved) headers.set(DEVICE_HEADER, saved)
    const res = await fetch(`${baseUrl}${path}`, { credentials: 'include', ...init, headers })
    const current = res.headers.get(DEVICE_HEADER)
    if (current && current !== saved) saveDeviceId(current)
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      throw new ApiError(res.status, body?.code ?? 'UNKNOWN', body?.message ?? '잠시 후 다시 시도해 주세요.')
    }
    return res.json() as Promise<T>
  }

  const postJson = <T>(path: string, body?: unknown) =>
    request<T>(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  return {
    /** 예식 정보 (입장 화면, 예식 정보 창) */
    getGuestbook() {
      return request<GuestbookInfo>('/api/guestbook')
    },

    /** 웨딩 갤러리 사진 (최대 20장) */
    getGallery() {
      return request<GalleryPhoto[]>('/api/gallery')
    },

    /** since 를 넘기면 그 이후 바뀐 캐릭터만 받는다 */
    getCharacters(since?: string | null) {
      const query = since ? `?since=${encodeURIComponent(since)}` : ''
      return request<CharacterSyncResponse>(`/api/characters${query}`)
    },

    /**
     * 사진으로 만들기 시작. 이름과 메시지는 후보를 고를 때(choose) 보낸다.
     * 동의: privacy·overseas 는 필수(서버도 확인, 없으면 CONSENT_REQUIRED), portfolio 는 선택
     */
    createCharacter(input: { photo: Blob; consent: { privacy: boolean; overseas: boolean; portfolio: boolean } }) {
      const form = new FormData()
      form.append('photo', input.photo, 'photo.jpg')
      form.append('privacyConsent', String(input.consent.privacy))
      form.append('overseasConsent', String(input.consent.overseas))
      form.append('portfolioConsent', String(input.consent.portfolio))
      return request<MyCharacter>('/api/characters', { method: 'POST', body: form })
    },

    /**
     * 지금 새로 만들 수 있는지. busy: AI 작업 자리가 다 참(서버는 동시에 3개까지 만든다),
     * full: 하객 인원(200명)이 다 참. 둘 중 하나라도 참이면 새 캐릭터 만들기를 받지 않는다
     */
    getCapacity() {
      return request<{ busy: boolean; full: boolean }>('/api/characters/capacity')
    },

    /** 이 기기에서 만든 캐릭터. 없으면 ApiError(code: NO_CHARACTER) */
    getMyCharacter() {
      return request<MyCharacter>('/api/characters/me')
    },

    /** 실패한 뒤 다시 만들기. photo 를 주면 그 사진으로 처음부터, 없으면 남은 사진으로 빠진 부분만 */
    retry(photo?: Blob) {
      const form = new FormData()
      if (photo) form.append('photo', photo, 'photo.jpg')
      return request<MyCharacter>('/api/characters/me/retry', { method: 'POST', body: form })
    },

    /** 후보를 고르면서 이름과 축하 메시지를 함께 보낸다 */
    choose(candidateId: number, name: string, dialogue: string) {
      return postJson<MyCharacter>('/api/characters/me/choose', { candidateId, name, dialogue })
    },
  }
}

export type ApiClient = ReturnType<typeof createApiClient>

/**
 * 관리자 화면용 API. 로그인 대신 서버 .env 의 ADMIN_TOKEN 과 같은 값을 X-Admin-Token 헤더로 보낸다.
 */
export function createAdminClient(token: string, baseUrl = '') {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${baseUrl}${path}`, { ...init, headers: { ...init.headers, 'X-Admin-Token': token } })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      throw new ApiError(res.status, body?.code ?? 'UNKNOWN', body?.message ?? '잠시 후 다시 시도해 주세요.')
    }
    return (res.status === 204 ? undefined : res.json()) as Promise<T>
  }

  return {
    status: () => request<AdminStatus>('/api/admin/status'),
    getGuestbook: () => request<GuestbookInfo>('/api/admin/guestbook'),
    updateGuestbook: (info: GuestbookInfo) =>
      request<GuestbookInfo>('/api/admin/guestbook', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(info),
      }),
    getGallery: () => request<GalleryPhoto[]>('/api/admin/gallery'),
    addPhoto: (photo: Blob) => {
      const form = new FormData()
      form.append('photo', photo, 'photo.jpg')
      return request<GalleryPhoto>('/api/admin/gallery', { method: 'POST', body: form })
    },
    deletePhoto: (id: number) => request<void>(`/api/admin/gallery/${id}`, { method: 'DELETE' }),
    /** 사진 순서 저장: 보여 줄 순서대로 id 전부. 그사이 사진이 바뀌었으면 400 INVALID_ORDER */
    reorderPhotos: (photoIds: number[]) =>
      request<void>('/api/admin/gallery/order', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photoIds }),
      }),
    /** 하객 캐릭터 (삭제한 것은 빼고, 최신순) */
    getCharacters: () => request<AdminCharacter[]>('/api/admin/characters'),
    /** 삭제: 정원·방명록 목록에서 뺀다 (하객 화면은 10초 안에 반영). 내용은 서버에 남아 복구할 수 있다 */
    deleteCharacter: (id: string) => request<void>(`/api/admin/characters/${id}`, { method: 'DELETE' }),
    /** 삭제한 캐릭터만 (최신순) */
    getDeletedCharacters: () => request<AdminCharacter[]>('/api/admin/characters/deleted'),
    /** 완전 삭제: DB 기록과 그림 파일까지. 먼저 삭제한 캐릭터만 되고 되돌릴 수 없다 */
    deleteCharacterPermanently: (id: string) => request<void>(`/api/admin/characters/${id}/permanent`, { method: 'DELETE' }),
  }
}

export type AdminClient = ReturnType<typeof createAdminClient>
