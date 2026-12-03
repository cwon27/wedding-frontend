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
    const closeButton = h('button', { class: 'close', 'aria-label': '닫기' }, '✕')
    closeButton.addEventListener('click', close)
    panel.replaceChildren(closeButton, ...content)
    overlay.hidden = false
  }
  return { show, close, panel }
}

/** 클립보드 복사 + 버튼에 잠깐 "복사됨" 표시 */
export async function copyText(text: string, button: HTMLElement) {
  try {
    await navigator.clipboard.writeText(text)
    const before = button.textContent
    button.textContent = '복사됨'
    window.setTimeout(() => (button.textContent = before), 1200)
  } catch {
    window.prompt('복사해 주세요', text)
  }
}
