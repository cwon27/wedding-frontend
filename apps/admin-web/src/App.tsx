import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { ApiError, COUPLE_DEFAULT_MESSAGES, createAdminClient, GUESTBOOK_INFO_MAX_LENGTH as MAX, type Account, type AdminCharacter, type AdminClient, type AdminStatus, type Character, type GalleryPhoto, type GuestbookInfo, type SheetIssue } from '@wedding/api'

import { Icon, type IconName } from './icons'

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
  { id: 'status', label: '현황', icon: 'status' },
  { id: 'info', label: '예식 정보', icon: 'info' },
  { id: 'gallery', label: '갤러리', icon: 'gallery' },
  { id: 'characters', label: '하객', icon: 'guests' },
] as const satisfies readonly { id: string; label: string; icon: IconName }[]
type MenuId = (typeof MENUS)[number]['id']

const errorText = (e: unknown) => (e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.')

/**
 * 관리자 화면. 로그인 대신 서버의 ADMIN_TOKEN 값(로컬은 .env, 운영은 Railway 변수)을 입력한다 (이 브라우저에 기억).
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

  // 폰: 위 막대 + 본문 + 아래 탭 / 넓은 화면(900px~): 탭이 왼쪽 세로 메뉴가 된다 (index.css)
  return (
    <div className="shell">
      <header className="topbar">
        <h1 className="pixel">
          <img src="/favicon.svg" alt="" />
          웨딩 방명록
        </h1>
        <button className="btn btn-ghost" onClick={logout}>
          <Icon name="logout" />
          나가기
        </button>
      </header>
      <nav className="tabbar" aria-label="관리 메뉴">
        {MENUS.map((m) => (
          <button
            key={m.id}
            className="tab"
            aria-current={m.id === current ? 'page' : undefined}
            onClick={() => {
              setCurrent(m.id)
              window.scrollTo({ top: 0 })
            }}
          >
            <Icon name={m.icon} />
            {m.label}
          </button>
        ))}
      </nav>
      <main className="content">
        {current === 'status' && <StatusPage api={api} onUnauthorized={logout} />}
        {current === 'info' && <InfoPage api={api} />}
        {current === 'gallery' && <GalleryPage api={api} />}
        {current === 'characters' && <CharactersPage api={api} />}
      </main>
    </div>
  )
}

/** 페이지 제목 + 한 줄 설명 */
function PageHead({ title, desc }: { title: string; desc?: ReactNode }) {
  return (
    <>
      <h2 className="page-title pixel">{title}</h2>
      {desc && <p className="page-desc">{desc}</p>}
    </>
  )
}

/** 라벨 + 입력칸 (+ 안내) */
function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  )
}

function Login({ onLogin }: { onLogin: (token: string) => void }) {
  const [value, setValue] = useState('')
  return (
    <div className="login">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (value.trim()) onLogin(value.trim())
        }}
      >
        <img src="/favicon.svg" alt="" />
        <h1 className="pixel">웨딩 방명록 관리</h1>
        <p className="hint">관리자 토큰을 입력해 주세요.</p>
        <input
          className="input"
          type="password"
          autoComplete="current-password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="관리자 토큰"
          autoFocus
        />
        <button className="btn btn-primary btn-block" type="submit">
          들어가기
        </button>
      </form>
    </div>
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

  if (error) return <p className="message is-error">{error}</p>
  if (!status) return <p className="message">불러오는 중...</p>
  const percent = (count: number, max: number) => Math.min(100, Math.round((count / max) * 100))
  const guests = percent(status.characterCount, status.maxCharacters)
  const photos = percent(status.galleryCount, status.maxGalleryPhotos)
  return (
    <>
      <PageHead title="현황" />
      {status.aiProblem && (
        // AI 를 쓸 수 없는 상태 (크레딧 소진, API 키 문제): 그동안 하객이 캐릭터를 못 만든다. 생성이 한 번 성공하면 사라진다
        <section className="card card-alert" role="alert">
          <h3 className="card-title">AI 를 쓸 수 없어요</h3>
          <p>{status.aiProblem.message}</p>
          <p className="hint">
            {new Date(status.aiProblem.since).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}부터. 그동안 실패한 하객은 다시 만들기 횟수가
            줄지 않아요. 해결한 뒤 하객이 다시 시도하면 돼요.
          </p>
        </section>
      )}
      <section className="card">
        <h3 className="card-title">하객 캐릭터</h3>
        <p className="stat-number">
          {status.characterCount} <small>/ {status.maxCharacters}명</small>
        </p>
        <div className="bar" role="progressbar" aria-valuenow={guests} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${guests}%` }} />
        </div>
        <p className="hint">상한에 닿으면 하객이 더 만들 수 없어요. 늘리려면 서버 설정을 바꿔야 해요.</p>
      </section>
      <section className="card">
        <h3 className="card-title">웨딩 갤러리</h3>
        <p className="stat-number">
          {status.galleryCount} <small>/ {status.maxGalleryPhotos}장</small>
        </p>
        <div className="bar" role="progressbar" aria-valuenow={photos} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${photos}%` }} />
        </div>
      </section>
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
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    api.getGuestbook().then(setInfo, (e) => setMessage(errorText(e)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!info) return <p className="message">{message || '불러오는 중...'}</p>
  const set = <K extends keyof GuestbookInfo>(key: K, value: GuestbookInfo[K]) => setInfo({ ...info, [key]: value })

  const save = async () => {
    setSaved(false)
    setMessage('저장하는 중...')
    try {
      setInfo(await api.updateGuestbook(info))
      setMessage('저장했어요. 하객 화면에 바로 반영돼요.')
      setSaved(true)
    } catch (e) {
      setMessage(errorText(e))
    }
  }

  return (
    <>
      <PageHead title="예식 정보" desc="하객 화면의 입장 화면, 예식 안내, 단상 위 신랑·신부에 나와요." />

      <section className="card">
        <h3 className="card-title">신랑 · 신부</h3>
        <div className="two-cols">
          <Field label="신랑 이름">
            <input className="input" value={info.groomName} maxLength={MAX.groomName} onChange={(e) => set('groomName', e.target.value)} />
          </Field>
          <Field label="신부 이름">
            <input className="input" value={info.brideName} maxLength={MAX.brideName} onChange={(e) => set('brideName', e.target.value)} />
          </Field>
        </div>
      </section>

      <section className="card">
        <h3 className="card-title">예식</h3>
        <Field label="일시 (한국 시간)">
          <input className="input" type="datetime-local" value={toLocalInput(info.weddingAt)} onChange={(e) => set('weddingAt', fromLocalInput(e.target.value))} />
        </Field>
        <Field label="장소">
          <input className="input" value={info.venueName ?? ''} maxLength={MAX.venueName} onChange={(e) => set('venueName', e.target.value)} placeholder="예: OO웨딩홀 가든홀" />
        </Field>
        <Field label="주소" hint="카카오 지도에 이 주소로 표시돼요.">
          <input className="input" value={info.venueAddress ?? ''} maxLength={MAX.venueAddress} onChange={(e) => set('venueAddress', e.target.value)} placeholder="도로명 주소" />
        </Field>
      </section>

      <section className="card">
        <h3 className="card-title">오시는 길</h3>
        <Field label="지하철">
          <input className="input" value={info.transitSubway ?? ''} maxLength={MAX.transitSubway} onChange={(e) => set('transitSubway', e.target.value)} placeholder="예: 5호선 발산역 3번 출구" />
        </Field>
        <Field label="버스">
          <input className="input" value={info.transitBus ?? ''} maxLength={MAX.transitBus} onChange={(e) => set('transitBus', e.target.value)} />
        </Field>
        <Field label="주차">
          <input className="input" value={info.transitParking ?? ''} maxLength={MAX.transitParking} onChange={(e) => set('transitParking', e.target.value)} />
        </Field>
      </section>

      <section className="card">
        <h3 className="card-title">단상 말풍선</h3>
        <p className="hint" style={{ marginBottom: 12 }}>
          각 1개. 기본 멘트와 번갈아 나와요. 비우면 기본 멘트만 나와요.
        </p>
        <Field label="신랑 멘트" hint={`기본: ${COUPLE_DEFAULT_MESSAGES.groom}`}>
          <input
            className="input"
            value={info.groomMessage ?? ''}
            maxLength={MAX.groomMessage}
            onChange={(e) => set('groomMessage', e.target.value)}
            placeholder="예: 와 주셔서 고마워요!"
          />
        </Field>
        <Field label="신부 멘트" hint={`기본: ${COUPLE_DEFAULT_MESSAGES.bride}`}>
          <input
            className="input"
            value={info.brideMessage ?? ''}
            maxLength={MAX.brideMessage}
            onChange={(e) => set('brideMessage', e.target.value)}
            placeholder="예: 맛있게 드시고 가세요!"
          />
        </Field>
      </section>

      <Accounts title="신랑 측 계좌" list={info.groomAccounts} onChange={(v) => set('groomAccounts', v)} />
      <Accounts title="신부 측 계좌" list={info.brideAccounts} onChange={(v) => set('brideAccounts', v)} />

      {/* 긴 양식 어디서든 바로 저장할 수 있게 화면 아래에 붙어 있다 */}
      <div className="savebar">
        <p className={`hint${saved ? ' is-ok' : ''}`} role="status">
          {message}
        </p>
        <button className="btn btn-primary" onClick={save}>
          저장
        </button>
      </div>
    </>
  )
}

function Accounts({ title, list, onChange }: { title: string; list: Account[]; onChange: (v: Account[]) => void }) {
  const update = (i: number, key: keyof Account, value: string) => onChange(list.map((a, j) => (j === i ? { ...a, [key]: value } : a)))
  return (
    <section className="card">
      <h3 className="card-title">{title}</h3>
      {list.length === 0 && <p className="hint">아직 없어요. 아래에서 추가해 주세요.</p>}
      {list.map((a, i) => (
        <div className="account" key={i}>
          <div className="account-head">
            <span>계좌 {i + 1}</span>
            <button className="btn btn-ghost btn-danger" onClick={() => onChange(list.filter((_, j) => j !== i))}>
              삭제
            </button>
          </div>
          <input className="input" value={a.holder} maxLength={MAX.accountHolder} onChange={(e) => update(i, 'holder', e.target.value)} placeholder="예금주 (예: 신랑 문형준)" aria-label="예금주" />
          <div className="account-bank">
            <input className="input" value={a.bank} maxLength={MAX.accountBank} onChange={(e) => update(i, 'bank', e.target.value)} placeholder="은행" aria-label="은행" />
            <input className="input" inputMode="numeric" value={a.number} maxLength={MAX.accountNumber} onChange={(e) => update(i, 'number', e.target.value)} placeholder="계좌번호" aria-label="계좌번호" />
          </div>
        </div>
      ))}
      <button className="btn btn-block add-account" onClick={() => onChange([...list, EMPTY_ACCOUNT])}>
        <Icon name="plus" />
        계좌 추가
      </button>
    </section>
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

  // ---- 순서 바꾸기 ----
  // 폰에서는 끌어 놓기(드래그)가 스크롤과 헷갈리고 손가락에 가려서, 사진마다 ‹ › 로 한 칸씩 옮긴다.
  // 바꾸는 동안은 화면에서만 순서를 바꾸고, "저장" 을 눌러야 서버에 한 번에 보낸다 ("취소" 하면 그대로)
  const [ordering, setOrdering] = useState<GalleryPhoto[] | null>(null)
  const [saving, setSaving] = useState(false)

  const move = (from: number, to: number) =>
    setOrdering((list) => {
      if (!list || to < 0 || to >= list.length) return list
      const next = [...list]
      const [picked] = next.splice(from, 1)
      next.splice(to, 0, picked)
      return next
    })

  const saveOrder = async () => {
    if (!ordering) return
    setSaving(true)
    try {
      await api.reorderPhotos(ordering.map((p) => p.id))
      setMessage('')
      setOrdering(null)
    } catch (e) {
      setMessage(errorText(e)) // 그사이 사진이 바뀌었으면 서버가 새로고침하라고 알려 준다
    } finally {
      setSaving(false)
      await reload()
    }
  }

  if (ordering) {
    return (
      <>
        <PageHead title="사진 순서 바꾸기" desc="‹ › 로 한 칸씩 옮겨요. 1번 사진이 갤러리를 열었을 때 가장 먼저 보여요." />
        {message && <p className="message is-error">{message}</p>}
        <div className="photos">
          {ordering.map((p, i) => (
            <div className="photo is-ordering" key={p.id}>
              <img src={p.url} alt={`웨딩 사진 ${i + 1}`} loading="lazy" />
              <span className="photo-number">{i + 1}</span>
              <div className="photo-move">
                <button aria-label={`${i + 1}번 사진을 앞으로`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                  <Icon name="left" />
                </button>
                <button aria-label={`${i + 1}번 사진을 뒤로`} disabled={i === ordering.length - 1} onClick={() => move(i, i + 1)}>
                  <Icon name="right" />
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="savebar">
          <button className="btn" disabled={saving} onClick={() => (setOrdering(null), setMessage(''))}>
            취소
          </button>
          <button className="btn btn-primary" disabled={saving} onClick={saveOrder}>
            {saving ? '저장하는 중...' : '순서 저장'}
          </button>
        </div>
      </>
    )
  }

  const full = photos.length >= MAX_GALLERY
  return (
    <>
      <PageHead
        title="웨딩 갤러리"
        desc={`${photos.length} / ${MAX_GALLERY}장 · 신부를 누르거나 메뉴에서 열면 하객이 볼 수 있어요. 큰 사진은 자동으로 줄여서 올려요.`}
      />
      {message && <p className="message">{message}</p>}
      {photos.length > 1 && (
        <button className="btn btn-block reorder-start" onClick={() => setOrdering(photos)}>
          <Icon name="reorder" />
          순서 바꾸기
        </button>
      )}
      <div className="photos">
        <label className={`photo-add${full ? ' is-disabled' : ''}`}>
          <Icon name="plus" />
          {full ? '가득 찼어요' : '사진 추가'}
          <input type="file" accept="image/*" multiple disabled={full} onChange={(e) => upload(e.target.files)} />
        </label>
        {photos.map((p, i) => (
          <div className="photo" key={p.id}>
            <img src={p.url} alt={`웨딩 사진 ${i + 1}`} loading="lazy" />
            <button className="photo-delete" aria-label={`웨딩 사진 ${i + 1} 지우기`} onClick={() => remove(p.id)}>
              <Icon name="close" />
            </button>
          </div>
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

/** 걷는 그림 자동 검사에서 걸린 점 → 관리자에게 보여 줄 말 */
const ISSUE_LABEL: Record<SheetIssue, string> = {
  face_size: '얼굴 크기가 칸마다 달라요',
  clothes_color: '옷 색이 정지 그림과 달라요',
  holes: '몸에 구멍이 보여요',
  leg_pose: '다리 모양이 이상해요',
}

/**
 * 하객 캐릭터 목록. 세 가지를 전환해 본다.
 * - 하객: 정원에 나오는 캐릭터(이름을 쓰고 입장 대기 중인 하객 포함). "삭제" 하면 정원과 방명록 목록에서 빠지고 삭제된 캐릭터로 옮겨 간다 (하객 화면은 10초 안에 반영)
 * - 만드는 중: 아직 정원에 없는 캐릭터 — 그림을 만드는 중, 그림은 나왔는데 이름을 안 쓰고 나감, 만들기 실패
 * - 삭제된 캐릭터: "완전 삭제" 하면 DB 기록과 그림 파일까지 사라진다. 되돌릴 수 없고, 그 하객은 새로 만들 수 있게 된다
 * 하객이 쓴 이름·메시지는 React 가 글자로만 넣는다 (HTML 로 해석하지 않음).
 */
type CharacterView = 'guests' | 'making' | 'deleted'

const VIEW_TEXT: Record<CharacterView, { label: string; desc: string; empty: string }> = {
  guests: { label: '하객', desc: '삭제하면 정원과 방명록 목록에서 사라지고, 삭제됨으로 옮겨져요.', empty: '아직 하객 캐릭터가 없어요.' },
  making: {
    label: '만드는 중',
    desc: '아직 정원에 없는 캐릭터예요. 그림을 만드는 중이거나, 그림을 보고 이름을 아직 안 쓴 하객, 만들기에 실패한 하객이 나와요.',
    empty: '만드는 중인 캐릭터가 없어요.',
  },
  deleted: {
    label: '삭제됨',
    desc: '정원에는 안 나오지만 기록과 그림은 남아 있어요. 필요 없으면 완전 삭제로 비울 수 있어요.',
    empty: '삭제된 캐릭터가 없어요.',
  },
}

/** 정원에 나오는 캐릭터인가 (하객 화면의 isVisible 과 같은 기준) */
const inGarden = (c: AdminCharacter) => c.status === 'complete' || c.status === 'pending_sprite'

function CharactersPage({ api }: { api: AdminClient }) {
  const [view, setView] = useState<CharacterView>('guests')
  const [guests, setGuests] = useState<AdminCharacter[] | null>(null)
  const [deleted, setDeleted] = useState<AdminCharacter[] | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([api.getCharacters(), api.getDeletedCharacters()]).then(
      ([g, d]) => {
        setGuests(g)
        setDeleted(d)
      },
      (e) => setMessage(errorText(e)),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!guests || !deleted) return <p className="message">{message || '불러오는 중...'}</p>

  const run = async (c: AdminCharacter, action: () => Promise<void>, done: () => void) => {
    setBusy(c.id)
    try {
      await action()
      done()
      setMessage('')
    } catch (e) {
      setMessage(errorText(e))
    } finally {
      setBusy(null)
    }
  }

  const nameOf = (c: AdminCharacter) => c.name ?? '(이름 없음)'
  const remove = (c: AdminCharacter) => {
    if (!window.confirm(`"${nameOf(c)}" 캐릭터를 삭제할까요?\n정원과 방명록 목록에서 사라지고, '삭제됨'으로 옮겨져요.`)) return
    void run(c, () => api.deleteCharacter(c.id), () => {
      setGuests(guests.filter((x) => x.id !== c.id))
      setDeleted([...deleted, c].sort((a, b) => b.createdAt.localeCompare(a.createdAt)))
    })
  }
  const removePermanently = (c: AdminCharacter) => {
    if (
      !window.confirm(
        `"${nameOf(c)}" 캐릭터를 완전히 지울까요?\n이름, 메시지, 그림이 모두 사라지고 되돌릴 수 없어요.\n이 하객은 캐릭터를 새로 만들 수 있게 돼요.`,
      )
    )
      return
    void run(c, () => api.deleteCharacterPermanently(c.id), () => setDeleted(deleted.filter((x) => x.id !== c.id)))
  }

  const showingDeleted = view === 'deleted'
  const lists: Record<CharacterView, AdminCharacter[]> = {
    guests: guests.filter(inGarden),
    making: guests.filter((c) => !inGarden(c)),
    deleted,
  }
  const list = lists[view]
  const badgeClass = (c: AdminCharacter) => (c.status === 'complete' ? 'is-complete' : c.status === 'failed' ? 'is-failed' : '')
  const switchTo = (next: CharacterView) => {
    setView(next)
    setMessage('')
  }

  return (
    <>
      <PageHead
        title="하객 캐릭터"
        desc={VIEW_TEXT[view].desc}
      />
      <div className="segments" role="group" aria-label="목록 고르기">
        {(['guests', 'making', 'deleted'] as const).map((v) => (
          <button key={v} className="segment" aria-pressed={view === v} onClick={() => switchTo(v)}>
            {VIEW_TEXT[v].label} {lists[v].length}
          </button>
        ))}
      </div>
      {message && <p className="message is-error">{message}</p>}
      {list.length === 0 && <p className="empty">{VIEW_TEXT[view].empty}</p>}
      <ul className="characters">
        {list.map((c) => (
          <li key={c.id} className="character">
            {c.imageUrl ? <img src={c.imageUrl} alt="" /> : <span className="no-image" />}
            <div>
              <div className="character-head">
                <p className="character-name">{c.name ?? '(아직 이름 없음)'}</p>
                {showingDeleted ? <span className="badge is-failed">삭제됨</span> : <span className={`badge ${badgeClass(c)}`}>{STATUS_LABEL[c.status]}</span>}
                {c.portfolioConsent && <span className="badge is-portfolio">포트폴리오 동의</span>}
                {c.spriteIssues.length > 0 && <span className="badge is-warning">확인 필요</span>}
              </div>
              {c.dialogue && <p className="character-message">{c.dialogue}</p>}
              {c.spriteIssues.length > 0 && (
                // 서버가 걷는 그림을 정지 그림과 비교해 찾은 것. 고치지는 않으니 정원에서 걷는 모습을 봐야 한다
                <p className="character-issue">걷는 그림: {c.spriteIssues.map((i) => ISSUE_LABEL[i]).join(', ')}</p>
              )}
              <div className="character-foot">
                <p className="hint">{new Date(c.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' })}</p>
                <button className="btn btn-danger" disabled={busy === c.id} onClick={() => (showingDeleted ? removePermanently(c) : remove(c))}>
                  <Icon name="trash" />
                  {showingDeleted ? '완전 삭제' : '삭제'}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
