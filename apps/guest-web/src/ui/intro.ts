import type { GuestbookInfo } from '@wedding/api'
import { h } from './dom'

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

  const intro = h(
    'div',
    { class: 'intro' },
    h('p', { class: 'intro-date' }, formatDate(info?.weddingAt ?? null)),
    h(
      'div',
      { class: 'intro-couple' },
      hero('/hero/groom.png', info?.groomName ?? '신랑'),
      h('img', { class: 'intro-heart', src: '/favicon.svg', alt: '' }),
      hero('/hero/bride.png', info?.brideName ?? '신부'),
    ),
    loading,
    h('p', { class: 'intro-footer' }, 'A gift from Chaewon 💗'),
  )
  document.body.append(intro)

  return {
    /** 정원이 준비되면 로딩(빙글 + 문구)을 입장 버튼으로 바꾼다. 누르면 입장 화면이 사라진다 */
    ready(onEnter: () => void) {
      window.clearInterval(timer)
      const button = h('button', { type: 'button', class: 'pixel-button intro-enter' }, '축하하러 들어가기')
      loading.replaceWith(button)
      button.addEventListener('click', () => {
        intro.classList.add('leaving')
        window.setTimeout(() => intro.remove(), 300)
        onEnter()
      })
    },
  }
}

function hero(src: string, name: string) {
  return h('figure', { class: 'intro-hero' }, h('img', { src, alt: name }), h('figcaption', {}, name))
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
