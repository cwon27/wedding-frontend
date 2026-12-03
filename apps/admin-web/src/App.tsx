import { useCallback, useEffect, useState } from 'react'
import { ApiError, COUPLE_DEFAULT_MESSAGES, COUPLE_MESSAGE_MAX_LENGTH, createAdminClient, type Account, type AdminClient, type AdminStatus, type Character, type GalleryPhoto, type GuestbookInfo } from '@wedding/api'

const TOKEN_KEY = 'wedding-admin-token'

/** 저장소 접근이 막힌 브라우저(사생활 보호 모드 등)에서도 화면이 깨지지 않게 */
const storage = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY) ?? ''
    } catch {
      return ''
    }
  },
  set: (v: string) => {
    try {
      if (v) localStorage.setItem(TOKEN_KEY, v)
      else localStorage.removeItem(TOKEN_KEY)
    } catch {
      // 저장 못 해도 이번 접속에서는 쓸 수 있다
    }
  },
}

const MENUS = [
  { id: 'status', label: '현황' },
  { id: 'info', label: '예식 정보' },
  { id: 'gallery', label: '웨딩 갤러리' },
  { id: 'characters', label: '하객 캐릭터' },
] as const
type MenuId = (typeof MENUS)[number]['id']

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.')

/**
 * 관리자 화면. 로그인 대신 서버 .env 의 ADMIN_TOKEN 값을 입력한다 (이 브라우저에 기억).
 */
export default function App() {
  const [token, setToken] = useState(storage.get)
  const [current, setCurrent] = useState<MenuId>('status')
  const api = token ? createAdminClient(token) : null

  if (!api) return <Login onLogin={(t) => (storage.set(t), setToken(t))} />

  const logout = () => {
    storage.set('')
    setToken('')
  }

  return (
    <div className="layout">
      <nav className="sidebar">
        <h1>도트 웨딩 방명록 관리</h1>
        {MENUS.map((m) => (
          <button key={m.id} aria-current={m.id === current ? 'page' : undefined} onClick={() => setCurrent(m.id)}>
            {m.label}
          </button>
        ))}
        <button className="logout" onClick={logout}>
          나가기
        </button>
      </nav>
      <main>
        {current === 'status' && <StatusPage api={api} onUnauthorized={logout} />}
        {current === 'info' && <InfoPage api={api} />}
        {current === 'gallery' && <GalleryPage api={api} />}
        {current === 'characters' && <CharactersPage api={api} />}
      </main>
    </div>
  )
}

function Login({ onLogin }: { onLogin: (token: string) => void }) {
  const [value, setValue] = useState('')
  return (
    <form
      className="login"
      onSubmit={(e) => {
        e.preventDefault()
        if (value.trim()) onLogin(value.trim())
      }}
    >
      <h1>도트 웨딩 방명록 관리</h1>
      <p>서버 .env 의 ADMIN_TOKEN 값을 입력해 주세요.</p>
      <input type="password" value={value} onChange={(e) => setValue(e.target.value)} placeholder="관리자 토큰" autoFocus />
      <button type="submit">들어가기</button>
    </form>
  )
}

/** 현황: 캐릭터 몇 명 / 상한, 갤러리 몇 장 / 상한 */
function StatusPage({ api, onUnauthorized }: { api: AdminClient; onUnauthorized: () => void }) {
  const [status, setStatus] = useState<AdminStatus | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api.status().then(setStatus, (e) => {
      if (e instanceof ApiError && e.status === 401) onUnauthorized()
      else setError(errorText(e))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (error) return <p className="error">{error}</p>
  if (!status) return <p>불러오는 중...</p>
  const percent = Math.round((status.characterCount / status.maxCharacters) * 100)
  return (
    <>
      <h2>현황</h2>
      <div className="card">
        <p className="label">하객 캐릭터</p>
        <p className="big">
          {status.characterCount} / {status.maxCharacters}명
        </p>
        <div className="bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${Math.min(100, percent)}%` }} />
        </div>
        <p className="hint">상한에 닿으면 하객이 더 만들 수 없어요. 늘리려면 서버 설정을 바꿔야 해요.</p>
      </div>
      <div className="card">
        <p className="label">웨딩 갤러리</p>
        <p className="big">
          {status.galleryCount} / {status.maxGalleryPhotos}장
        </p>
      </div>
    </>
  )
}

const EMPTY_ACCOUNT: Account = { holder: '', bank: '', number: '' }

/** datetime-local 입력(한국 시간) ↔ ISO 문자열 */
const toLocalInput = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 9 * 3600_000).toISOString().slice(0, 16) : ''
const fromLocalInput = (value: string) => (value ? `${value}:00+09:00` : null)

function InfoPage({ api }: { api: AdminClient }) {
  const [info, setInfo] = useState<GuestbookInfo | null>(null)
  const [message, setMessage] = useState('')
  useEffect(() => {
    api.getGuestbook().then(setInfo, (e) => setMessage(errorText(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!info) return <p>{message || '불러오는 중...'}</p>
  const set = <K extends keyof GuestbookInfo>(key: K, value: GuestbookInfo[K]) => setInfo({ ...info, [key]: value })

  const save = async () => {
    setMessage('저장하는 중...')
    try {
      setInfo(await api.updateGuestbook(info))
      setMessage('저장했어요. 하객 화면에 바로 반영돼요.')
    } catch (e) {
      setMessage(errorText(e))
    }
  }

  return (
    <>
      <h2>예식 정보</h2>
      <div className="form">
        <label>
          신랑 이름 <input value={info.groomName} onChange={(e) => set('groomName', e.target.value)} />
        </label>
        <label>
          신부 이름 <input value={info.brideName} onChange={(e) => set('brideName', e.target.value)} />
        </label>
        <label>
          예식 일시 (한국 시간)
          <input type="datetime-local" value={toLocalInput(info.weddingAt)} onChange={(e) => set('weddingAt', fromLocalInput(e.target.value))} />
        </label>
        <label>
          예식 장소 <input value={info.venueName ?? ''} onChange={(e) => set('venueName', e.target.value)} placeholder="예: OO웨딩홀 가든홀" />
        </label>
        <label>
          주소 (카카오 지도에 표시) <input value={info.venueAddress ?? ''} onChange={(e) => set('venueAddress', e.target.value)} placeholder="도로명 주소" />
        </label>
        <label>
          지하철 <input value={info.transitSubway ?? ''} onChange={(e) => set('transitSubway', e.target.value)} />
        </label>
        <label>
          버스 <input value={info.transitBus ?? ''} onChange={(e) => set('transitBus', e.target.value)} />
        </label>
        <label>
          주차 <input value={info.transitParking ?? ''} onChange={(e) => set('transitParking', e.target.value)} />
        </label>
        <fieldset>
          <legend>정원 단상 말풍선 (각 1개, 비우면 기본 멘트만)</legend>
          <label>
            신랑 멘트
            <input
              value={info.groomMessage ?? ''}
              maxLength={COUPLE_MESSAGE_MAX_LENGTH}
              onChange={(e) => set('groomMessage', e.target.value)}
              placeholder="예: 와 주셔서 고마워요!"
            />
            <small className="hint">기본 멘트 "{COUPLE_DEFAULT_MESSAGES.groom}" 와 번갈아 나와요</small>
          </label>
          <label>
            신부 멘트
            <input
              value={info.brideMessage ?? ''}
              maxLength={COUPLE_MESSAGE_MAX_LENGTH}
              onChange={(e) => set('brideMessage', e.target.value)}
              placeholder="예: 맛있게 드시고 가세요!"
            />
            <small className="hint">기본 멘트 "{COUPLE_DEFAULT_MESSAGES.bride}" 와 번갈아 나와요</small>
          </label>
        </fieldset>
        <Accounts title="신랑 측 계좌" list={info.groomAccounts} onChange={(v) => set('groomAccounts', v)} />
        <Accounts title="신부 측 계좌" list={info.brideAccounts} onChange={(v) => set('brideAccounts', v)} />
        <button className="primary" onClick={save}>
          저장
        </button>
        {message && <p className="hint">{message}</p>}
      </div>
    </>
  )
}

function Accounts({ title, list, onChange }: { title: string; list: Account[]; onChange: (v: Account[]) => void }) {
  const update = (i: number, key: keyof Account, value: string) => onChange(list.map((a, j) => (j === i ? { ...a, [key]: value } : a)))
  return (
    <fieldset>
      <legend>{title}</legend>
      {list.map((a, i) => (
        <div className="account-row" key={i}>
          <input value={a.holder} onChange={(e) => update(i, 'holder', e.target.value)} placeholder="예금주 (예: 신랑 문형준)" />
          <input value={a.bank} onChange={(e) => update(i, 'bank', e.target.value)} placeholder="은행" />
          <input value={a.number} onChange={(e) => update(i, 'number', e.target.value)} placeholder="계좌번호" />
          <button onClick={() => onChange(list.filter((_, j) => j !== i))}>삭제</button>
        </div>
      ))}
      <button onClick={() => onChange([...list, EMPTY_ACCOUNT])}>계좌 추가</button>
    </fieldset>
  )
}

/** 큰 사진을 긴 변 1600px JPEG 로 줄여 올린다 (하객 폰에서 빨리 열리게) */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('변환 실패'))), 'image/jpeg', 0.85))
}

const MAX_GALLERY = 20

function GalleryPage({ api }: { api: AdminClient }) {
  const [photos, setPhotos] = useState<GalleryPhoto[]>([])
  const [message, setMessage] = useState('')
  const reload = useCallback(() => api.getGallery().then(setPhotos, (e) => setMessage(errorText(e))), [api])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void reload(), [])

  const upload = async (files: FileList | null) => {
    if (!files) return
    const room = MAX_GALLERY - photos.length
    const chosen = Array.from(files).slice(0, room)
    if (files.length > room) setMessage(`최대 ${MAX_GALLERY}장이라 ${chosen.length}장만 올려요.`)
    for (const [i, file] of chosen.entries()) {
      setMessage(`올리는 중... (${i + 1}/${chosen.length})`)
      try {
        await api.addPhoto(await shrink(file))
      } catch (e) {
        setMessage(errorText(e))
        break
      }
    }
    await reload()
    setMessage('')
  }

  const remove = async (id: number) => {
    if (!window.confirm('이 사진을 지울까요?')) return
    await api.deletePhoto(id).catch((e) => setMessage(errorText(e)))
    await reload()
  }

  return (
    <>
      <h2>
        웨딩 갤러리 ({photos.length}/{MAX_GALLERY})
      </h2>
      <label className="upload">
        사진 추가
        <input type="file" accept="image/*" multiple disabled={photos.length >= MAX_GALLERY} onChange={(e) => upload(e.target.files)} />
      </label>
      {message && <p className="hint">{message}</p>}
      <div className="photos">
        {photos.map((p) => (
          <figure key={p.id}>
            <img src={p.url} alt="" />
            <button onClick={() => remove(p.id)}>삭제</button>
          </figure>
        ))}
      </div>
    </>
  )
}

/** 하객 캐릭터 상태 → 관리자에게 보여 줄 말 */
const STATUS_LABEL: Record<Character['status'], string> = {
  pending_candidates: '후보 만드는 중',
  choosing: '후보 고르는 중',
  pending_sprite: '입장 대기 중',
  complete: '정원에 있음',
  failed: '만들기 실패',
}

/**
 * 하객 캐릭터 목록과 숨기기. 부적절한 이름·메시지나 같은 사람의 중복 캐릭터를 정원과 방명록 목록에서 뺀다.
 * 숨겨도 지워지지 않아서 "다시 보이기" 로 되돌릴 수 있다. 하객 화면은 10초 안에 반영된다.
 * 하객이 쓴 이름·메시지는 React 가 글자로만 넣는다 (HTML 로 해석하지 않음).
 */
function CharactersPage({ api }: { api: AdminClient }) {
  const [list, setList] = useState<Character[] | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    api.getCharacters().then(setList, (e) => setMessage(errorText(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const toggle = async (c: Character) => {
    if (!c.hidden && !window.confirm(`"${c.name ?? '(이름 없음)'}" 캐릭터를 숨길까요? 정원과 방명록 목록에서 사라져요.`)) return
    setBusy(c.id)
    try {
      const updated = await api.setCharacterHidden(c.id, !c.hidden)
      setList((prev) => prev?.map((x) => (x.id === updated.id ? updated : x)) ?? null)
      setMessage('')
    } catch (e) {
      setMessage(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  if (!list) return <p className="hint">{message || '불러오는 중...'}</p>
  const hiddenCount = list.filter((c) => c.hidden).length

  return (
    <>
      <h2>
        하객 캐릭터 ({list.length}명{hiddenCount ? `, 숨김 ${hiddenCount}` : ''})
      </h2>
      <p className="hint">숨겨도 하객 수(200명 상한)에는 그대로 들어가요. 숨긴 캐릭터는 다시 보이게 할 수 있어요.</p>
      {message && <p className="error">{message}</p>}
      {list.length === 0 && <p className="hint">아직 하객 캐릭터가 없어요.</p>}
      <ul className="characters">
        {list.map((c) => (
          <li key={c.id} className={c.hidden ? 'is-hidden' : undefined}>
            {c.imageUrl ? <img src={c.imageUrl} alt="" /> : <span className="no-image" />}
            <div>
              <p className="character-name">
                {c.name ?? '(아직 이름 없음)'} <span className="badge">{c.hidden ? '숨김' : STATUS_LABEL[c.status]}</span>
              </p>
              {c.dialogue && <p className="character-message">{c.dialogue}</p>}
              <p className="hint">{new Date(c.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}</p>
            </div>
            <button disabled={busy === c.id} onClick={() => toggle(c)}>
              {c.hidden ? '다시 보이기' : '숨기기'}
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}
