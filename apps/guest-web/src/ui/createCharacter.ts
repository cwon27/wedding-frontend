import { ApiError, type ApiClient, type MyCharacter } from '@wedding/api'
import { MY_CHARACTER_POLL_MS } from '../config'
import { shrinkPhoto } from './photo'

const MAX_NAME = 20
const MAX_DIALOGUE = 100

/** 작은 DOM 헬퍼: h('div', { class: 'x' }, child1, 'text') */
function h<K extends keyof HTMLElementTagNameMap>(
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

/**
 * 캐릭터 만들기 창.
 * 서버의 내 캐릭터 상태를 보고 화면을 고른다: 입력 → 생성 대기 → 후보 선택 → 걷기 준비 → 완료.
 * 창을 닫았다가 다시 열어도 서버 상태에서 이어서 진행된다.
 */
export function createCharacterDialog(api: ApiClient, onComplete: (character: MyCharacter) => void) {
  const panel = h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': '캐릭터 만들기' })
  const overlay = h('div', { class: 'overlay', hidden: true }, panel)
  document.body.append(overlay)

  let pollTimer: number | undefined
  let selected: number | null = null

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close()
  })

  function close() {
    overlay.hidden = true
    window.clearTimeout(pollTimer)
  }

  async function open() {
    overlay.hidden = false
    render(h('p', { class: 'muted' }, '불러오는 중...'))
    try {
      show(await api.getMyCharacter())
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NO_CHARACTER') renderForm()
      else renderError(e)
    }
  }

  function render(...content: Node[]) {
    const closeButton = h('button', { class: 'close', 'aria-label': '닫기' }, '✕')
    closeButton.addEventListener('click', close)
    panel.replaceChildren(closeButton, ...content)
  }

  /** 서버 상태에 맞는 화면 */
  function show(me: MyCharacter) {
    window.clearTimeout(pollTimer)
    switch (me.status) {
      case 'pending_candidates':
        renderWaiting('픽셀 옷 입는 중...', me)
        break
      case 'choosing':
        renderChoose(me)
        break
      case 'pending_sprite':
        renderWaiting('걷는 연습 중...', me)
        break
      case 'complete':
        renderDone(me)
        onComplete(me)
        break
      case 'failed':
        render(h('h2', {}, '캐릭터를 만들지 못했어요'), h('p', { class: 'muted' }, '잠시 후 다시 시도해 주세요.'))
        break
    }
  }

  function poll() {
    pollTimer = window.setTimeout(async () => {
      if (overlay.hidden) return
      try {
        show(await api.getMyCharacter())
      } catch {
        poll() // 일시적인 네트워크 오류는 다음 확인에서 다시 시도
      }
    }, MY_CHARACTER_POLL_MS)
  }

  function renderForm() {
    const preview = h('img', { class: 'photo-preview', alt: '', hidden: true })
    const photo = h('input', { type: 'file', accept: 'image/*', required: true })
    const name = h('input', { type: 'text', maxlength: String(MAX_NAME), placeholder: '이름', required: true })
    const dialogue = h('textarea', {
      maxlength: String(MAX_DIALOGUE),
      rows: '3',
      placeholder: '축하 메시지 (캐릭터 말풍선에 나와요)',
      required: true,
    })
    const error = h('p', { class: 'error', role: 'alert' })
    const submit = h('button', { type: 'submit', class: 'primary' }, '캐릭터 만들기')

    photo.addEventListener('change', () => {
      const file = photo.files?.[0]
      preview.hidden = !file
      if (file) preview.src = URL.createObjectURL(file)
    })

    const form = h(
      'form',
      { class: 'form' },
      h('label', { class: 'photo-picker' }, preview, h('span', {}, '사진 고르기'), photo),
      name,
      dialogue,
      error,
      submit,
    )
    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      const file = photo.files?.[0]
      if (!file) return
      submit.disabled = true
      error.textContent = ''
      try {
        const me = await api.createCharacter({
          name: name.value.trim(),
          dialogue: dialogue.value.trim(),
          photo: await shrinkPhoto(file),
        })
        show(me)
      } catch (err) {
        error.textContent = err instanceof ApiError ? err.message : '사진을 올리지 못했어요. 다시 시도해 주세요.'
        submit.disabled = false
      }
    })

    render(
      h('h2', {}, '캐릭터 만들기'),
      h('p', { class: 'muted' }, '얼굴이 잘 보이는 사진을 올리면 나를 닮은 픽셀 캐릭터가 만들어져요.'),
      form,
    )
  }

  function renderWaiting(title: string, me: MyCharacter) {
    const position =
      me.queuePosition && me.queuePosition > 1 ? `앞에 ${me.queuePosition - 1}명이 기다리고 있어요` : '곧 완성돼요'
    render(h('h2', {}, title), h('div', { class: 'spinner', 'aria-hidden': 'true' }), h('p', { class: 'muted' }, position))
    poll()
  }

  function renderChoose(me: MyCharacter) {
    selected = null
    const confirm = h('button', { class: 'primary', disabled: true }, '이 캐릭터로 할게요')
    const grid = h('div', { class: 'candidates' })
    for (const candidate of me.candidates) {
      const button = h('button', { class: 'candidate', 'aria-pressed': 'false' }, h('img', { src: candidate.url, alt: '후보 캐릭터' }))
      button.addEventListener('click', () => {
        selected = candidate.id
        grid.querySelectorAll('.candidate').forEach((b) => b.setAttribute('aria-pressed', String(b === button)))
        confirm.disabled = false
      })
      grid.append(button)
    }

    const regenerate = h(
      'button',
      { class: 'secondary', disabled: me.regenerationsLeft === 0 },
      me.regenerationsLeft > 0 ? `다시 만들기 (${me.regenerationsLeft}번 남음)` : '다시 만들기를 모두 사용했어요',
    )
    const error = h('p', { class: 'error', role: 'alert' })

    confirm.addEventListener('click', () => act(() => api.choose(selected!)))
    regenerate.addEventListener('click', () => act(() => api.regenerate()))

    async function act(call: () => Promise<MyCharacter>) {
      confirm.disabled = regenerate.disabled = true
      try {
        show(await call())
      } catch (err) {
        error.textContent = err instanceof ApiError ? err.message : '다시 시도해 주세요.'
        show(await api.getMyCharacter())
      }
    }

    render(h('h2', {}, '마음에 드는 캐릭터를 골라 주세요'), grid, error, confirm, regenerate)
  }

  function renderDone(me: MyCharacter) {
    const go = h('button', { class: 'primary' }, '정원으로 가기')
    go.addEventListener('click', close)
    render(
      h('h2', {}, `${me.name}님의 캐릭터가 입장했어요!`),
      h('img', { class: 'done-image', src: me.imageUrl ?? '', alt: '내 캐릭터' }),
      h('p', { class: 'muted' }, `“${me.dialogue}”`),
      go,
    )
  }

  function renderError(e: unknown) {
    render(h('h2', {}, '문제가 생겼어요'), h('p', { class: 'muted' }, e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.'))
  }

  return { open, close }
}
