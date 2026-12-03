import { h } from './dom'

/** 잠깐 떠 있다 사라지는 짧은 안내 (하단 버튼 바로 위, 가운데) */
const SHOW_MS = 2200

let current: { el: HTMLElement; timer: number } | null = null

export function showToast(message: string) {
  // 연달아 누르면 새로 띄우지 않고 같은 안내의 시간만 늘린다 (여러 장이 겹치지 않게)
  if (current) {
    window.clearTimeout(current.timer)
    current.el.textContent = message
    current.timer = window.setTimeout(hide, SHOW_MS)
    return
  }
  const el = h('div', { class: 'toast', role: 'status' }, message)
  document.querySelector('#app')!.append(el)
  current = { el, timer: window.setTimeout(hide, SHOW_MS) }
}

function hide() {
  if (!current) return
  const { el } = current
  current = null
  el.classList.add('leaving') // 서서히 사라진 뒤 지운다
  el.addEventListener('animationend', () => el.remove(), { once: true })
}
