import { AWAY_RELOAD_MS } from './config'

/** 최근 자동 새로고침 시각들 (이 탭에서만, 탭을 닫으면 사라진다) */
const RELOADS_KEY = 'wedding:auto-reloads'
/** 이 시간 안에 */
const RELOAD_WINDOW_MS = 10 * 60 * 1000
/** 최대 이만큼만 자동 새로고침 */
const MAX_RELOADS = 2
/** 직전 자동 새로고침과 적어도 이만큼 떨어져야 */
const MIN_RELOAD_GAP_MS = 60 * 1000

/**
 * 예시 방명록과 같은 자동 새로고침:
 * 1) 다른 앱·탭으로 가서 AWAY_RELOAD_MS(5분) 넘게 있다가 돌아오면 → 새로고침해서 입장 화면부터 (새 하객도 처음부터 다시 받는다)
 * 2) 폰이 메모리를 아끼려고 캔버스 그래픽(WebGL)을 버리면 → 정원이 까맣게 멈추므로 새로고침
 * 화면을 보고만 있는 시간은 세지 않는다 (구경하던 하객을 갑자기 내보내지 않게).
 * 창(만들기, 예식 안내 등)이 열려 있으면 하지 않는다 — 입력하던 이름·메시지가 날아가지 않게.
 * 계속 오류가 나는 폰에서 끝없이 새로고침되지 않도록 10분에 2번, 1분 간격까지만 한다.
 */
export function enableAutoReload(canvas: HTMLCanvasElement) {
  let hiddenAt = 0
  let graphicsLost = false

  const reload = () => {
    if (document.querySelector('.overlay:not([hidden])')) return
    if (!allowReload()) return
    window.location.reload()
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      hiddenAt = Date.now()
      return
    }
    const away = hiddenAt ? Date.now() - hiddenAt : 0
    hiddenAt = 0
    if (graphicsLost || away >= AWAY_RELOAD_MS) reload()
  })

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault() // 기본 동작(그냥 멈춤) 대신 우리가 처리
    graphicsLost = true
    if (!document.hidden) reload() // 보고 있는 중이면 바로, 아니면 돌아왔을 때
  })
}

/** 최근 자동 새로고침 기록을 보고 이번에 해도 되는지. 되면 기록에 추가 */
function allowReload(now = Date.now()) {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(RELOADS_KEY) || '[]')
    const recent = (Array.isArray(saved) ? saved : []).filter((t): t is number => typeof t === 'number' && now - t < RELOAD_WINDOW_MS)
    if (recent.length >= MAX_RELOADS) return false
    if (recent.length && now - recent[recent.length - 1] < MIN_RELOAD_GAP_MS) return false
    recent.push(now)
    sessionStorage.setItem(RELOADS_KEY, JSON.stringify(recent))
    return true
  } catch {
    return false // 저장소를 못 쓰면 무한 새로고침을 막을 수 없으니 하지 않는다
  }
}
