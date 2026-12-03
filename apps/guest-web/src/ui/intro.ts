import type { GuestbookInfo } from '@wedding/api'
import groomSheetUrl from '../assets/couple/groom-idle.webp'
import brideSheetUrl from '../assets/couple/bride-idle.webp'
import { COUPLE_FRAME_MS } from '../config'
import { h } from './dom'

/** 대기 애니메이션 시트: 4열 x 3행 (원본 칸 192px). 입장 화면에서는 칸을 HERO_SIZE 로 보여 준다 */
const SHEET_COLUMNS = 4
const SHEET_FRAMES = 12
const SHEET_ROWS = 3
const HERO_SIZE = 128

/**
 * 입장 화면: 흐리게 깐 식장 배경 위에 예식 날짜, 신랑·신부 캐릭터와 하트, 이름, 입장 버튼.
 * 정원(배경, 하객 캐릭터)을 뒤에서 불러오는 동안 버튼 자리에 로딩 표시를 두고, 돌아가는 로딩과 문구를 두고, 준비되면 "축하하러 들어가기" 버튼으로 바꾼다.
 */
/** 정원을 불러오는 동안 돌아가며 보여 줄 문구 */
const LOADING_MESSAGES = [
  '촛불을 하나씩 켜고 있어요...',
  '꽃길을 마지막으로 다듬고 있어요...',
  '신부가 부케를 고르고 있어요...',
  '하객분들 자리를 안내하고 있어요...',
]
const MESSAGE_INTERVAL_MS = 1800

export function showIntro(info: GuestbookInfo | null) {
  const message = h('p', { class: 'intro-loading-text' }, LOADING_MESSAGES[0])
  const loading = h('div', { class: 'intro-loading', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), message)
  let i = 0
  const timer = window.setInterval(() => {
    i = (i + 1) % LOADING_MESSAGES.length
    message.textContent = LOADING_MESSAGES[i]
  }, MESSAGE_INTERVAL_MS)

  // 정원 단상과 같은 대기 애니메이션. 신부는 반 바퀴 늦게 시작해 둘이 똑같이 움직이지 않게
  const groom = hero(groomSheetUrl, info?.groomName ?? '신랑', 0)
  const bride = hero(brideSheetUrl, info?.brideName ?? '신부', SHEET_FRAMES / 2)
  const animation = window.setInterval(() => {
    groom.next()
    bride.next()
  }, COUPLE_FRAME_MS)

  const intro = h(
    'div',
    { class: 'intro' },
    h('p', { class: 'intro-date' }, formatDate(info?.weddingAt ?? null)),
    h(
      'div',
      { class: 'intro-couple' },
      groom.figure,
      h('img', { class: 'intro-heart', src: '/favicon.svg', alt: '' }),
      bride.figure,
    ),
    // 로딩(빙글 + 문구)과 버튼은 높이가 달라서, 그대로 바꿔 끼우면 가운데 정렬이 다시 계산돼 신랑·신부가 움직인다.
    // 높이가 고정된 칸에 넣고 칸 안에서만 바꾼다
    h('div', { class: 'intro-slot' }, loading),
    h('p', { class: 'intro-footer' }, 'A gift from Chaewon 💗'),
  )
  // 폰 크기 무대(#app) 안에 띄운다. PC 에서도 정원과 같은 크기로 보인다
  document.querySelector('#app')!.append(intro)

  return {
    /** 정원이 준비되면 로딩(빙글 + 문구)을 입장 버튼으로 바꾼다. 누르면 입장 화면이 사라진다 */
    ready(onEnter: () => void) {
      window.clearInterval(timer)
      const button = h('button', { type: 'button', class: 'pixel-button intro-enter' }, '축하하러 들어가기')
      loading.replaceWith(button)
      button.addEventListener('click', () => {
        intro.classList.add('leaving')
        window.setTimeout(() => {
          window.clearInterval(animation)
          intro.remove()
        }, 300)
        onEnter()
      })
    },
  }
}

/** 신랑 또는 신부 한 명: 시트를 배경으로 깐 칸 + 이름. next() 로 다음 프레임 */
function hero(sheetUrl: string, name: string, startFrame: number) {
  const sprite = h('div', { class: 'intro-hero-sprite', role: 'img', 'aria-label': name })
  sprite.style.backgroundImage = `url(${sheetUrl})`
  sprite.style.width = sprite.style.height = `${HERO_SIZE}px`
  // 시트 전체를 칸 HERO_SIZE 기준으로 줄여 깔고, 보여 줄 칸만 background-position 으로 고른다
  sprite.style.backgroundSize = `${HERO_SIZE * SHEET_COLUMNS}px ${HERO_SIZE * SHEET_ROWS}px`
  let frame = startFrame
  const show = () => {
    const x = (frame % SHEET_COLUMNS) * HERO_SIZE
    const y = Math.floor(frame / SHEET_COLUMNS) * HERO_SIZE
    sprite.style.backgroundPosition = `-${x}px -${y}px`
  }
  show()
  return {
    figure: h('figure', { class: 'intro-hero' }, sprite, h('figcaption', {}, name)),
    next() {
      frame = (frame + 1) % SHEET_FRAMES
      show()
    },
  }
}

/** 2027-04-10T11:00:00+09:00 → 2027. 04. 10 SAT 11:00 (한국 시간 기준) */
function formatDate(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const parts = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(d)
    .reduce<Record<string, string>>((acc, p) => ({ ...acc, [p.type]: p.value }), {})
  const time = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(d)
    .toUpperCase() // 예: SAT 11:00
  return `${parts.year}. ${parts.month}. ${parts.day} ${time}`
}
