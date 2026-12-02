import type { GuestbookInfo } from '@wedding/api'
import { h } from './dom'

/**
 * 입장 화면: 흐리게 깐 식장 배경 위에 예식 날짜, 신랑·신부 캐릭터와 하트, 이름, 입장 버튼.
 * 정원(배경, 하객 캐릭터)을 뒤에서 불러오는 동안 버튼 자리에 로딩 표시를 두고, 준비되면 "축하하러 들어가기" 로 바꾼다.
 */
export function showIntro(info: GuestbookInfo | null) {
  const button = h('button', { type: 'button', class: 'pixel-button intro-enter', disabled: true }, h('span', { class: 'dots', 'aria-label': '불러오는 중' }, '...'))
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
    button,
  )
  document.body.append(intro)

  return {
    /** 정원이 준비되면 로딩 표시를 입장 버튼으로 바꾼다. 누르면 입장 화면이 사라진다 */
    ready(onEnter: () => void) {
      button.replaceChildren('축하하러 들어가기')
      button.disabled = false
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
