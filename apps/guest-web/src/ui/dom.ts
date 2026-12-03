import { icon } from './icons'

/** 작은 DOM 헬퍼: h('div', { class: 'x' }, child1, 'text') */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false) continue
    el.setAttribute(k, v === true ? '' : v)
  }
  el.append(...children)
  return el
}

/** 닫기 버튼과 바깥 누르기로 닫히는 모달. content 를 바꿔 끼워 쓴다 */
export function createModal(label: string) {
  const panel = h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': label })
  const overlay = h('div', { class: 'overlay', hidden: true }, panel)
  // 폰 크기 무대(#app) 안에 띄운다. PC 에서도 창 전체가 아니라 무대만 어둡게 덮는다
  document.querySelector('#app')!.append(overlay)
  const close = () => {
    overlay.hidden = true
  }
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close()
  })
  const show = (...content: Node[]) => {
    fillPanel(panel, close, content)
    overlay.hidden = false
  }
  return { show, close, panel }
}

/**
 * 모든 창의 공통 틀: 닫기 버튼 + (첫 번째가 h2 면) 위에 고정된 제목 + 스크롤되는 본문(.panel-body).
 * 제목이 고정이라 내용이 길어 스크롤해도 무슨 창인지 보이고, 닫기 버튼이 제목과 겹치지 않는다.
 */
export function fillPanel(panel: HTMLElement, close: () => void, content: Node[]) {
  const closeButton = h('button', { type: 'button', class: 'close', 'aria-label': '닫기' }, icon('close'))
  closeButton.addEventListener('click', close)
  const [first, ...rest] = content
  const hasTitle = first instanceof HTMLHeadingElement && first.tagName === 'H2'
  const body = h('div', { class: hasTitle ? 'panel-body' : 'panel-body no-title' }, ...(hasTitle ? rest : content))
  panel.replaceChildren(closeButton, ...(hasTitle ? [first] : []), body)
  body.scrollTop = 0
}

/** 클립보드 복사 + 버튼 아이콘을 잠깐 체크 표시로 바꾼다 (복사 아이콘 버튼용) */
export async function copyText(text: string, button: HTMLElement) {
  try {
    await navigator.clipboard.writeText(text)
    if (button.classList.contains('copied')) return // 체크 표시 중에 또 누르면 표시만 건너뛴다
    const before = [...button.childNodes]
    button.replaceChildren(icon('check'))
    button.classList.add('copied')
    window.setTimeout(() => {
      button.replaceChildren(...before)
      button.classList.remove('copied')
    }, 1200)
  } catch {
    window.prompt('복사해 주세요', text)
  }
}
