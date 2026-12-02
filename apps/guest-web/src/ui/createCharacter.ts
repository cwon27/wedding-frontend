import { ApiError, type ApiClient, type MyCharacter, type Preset, type PresetId } from '@wedding/api'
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
 *
 * 입력 화면에서는 "사진으로 나를 닮은 캐릭터" 또는 "기본 캐릭터(여자/남자)" 중 하나를 고른다.
 * 기본 캐릭터는 AI 를 거치지 않아 바로 완료되고, AI 생성이 실패했을 때도 기본 캐릭터로 입장할 수 있다.
 */
export function createCharacterDialog(api: ApiClient, onComplete: (character: MyCharacter) => void) {
  const panel = h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': '캐릭터 만들기' })
  const overlay = h('div', { class: 'overlay', hidden: true }, panel)
  document.body.append(overlay)

  let pollTimer: number | undefined
  let presets: Preset[] | null = null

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
      if (e instanceof ApiError && e.code === 'NO_CHARACTER') await renderForm()
      else renderError(e)
    }
  }

  function render(...content: Node[]) {
    const closeButton = h('button', { class: 'close', 'aria-label': '닫기' }, '✕')
    closeButton.addEventListener('click', close)
    panel.replaceChildren(closeButton, ...content)
  }

  /** 기본 캐릭터 목록은 바뀌지 않으니 한 번만 받아 둔다 */
  async function loadPresets() {
    presets ??= await api.getPresets()
    return presets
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
        void renderFailed(me)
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

  /** 기본 캐릭터 버튼 묶음. 고르면 onPick 이 불린다 */
  function presetButtons(list: Preset[], onPick: (id: PresetId, button: HTMLButtonElement) => void) {
    const group = h('div', { class: 'presets' })
    for (const preset of list) {
      const button = h(
        'button',
        { type: 'button', class: 'preset', 'aria-pressed': 'false' },
        h('img', { src: preset.imageUrl, alt: '' }),
        h('span', {}, preset.label),
      )
      button.addEventListener('click', () => onPick(preset.id, button))
      group.append(button)
    }
    return group
  }

  /** 사진 고르기 칸 (미리보기 포함). 고르면 onPick, clear() 로 비운다 */
  function photoPicker(label: string, onPick: (file: File) => void) {
    const preview = h('img', { class: 'photo-preview', alt: '', hidden: true })
    const input = h('input', { type: 'file', accept: 'image/*' })
    const picker = h('label', { class: 'photo-picker' }, preview, h('span', {}, label), input)
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) return
      preview.src = URL.createObjectURL(file)
      preview.hidden = false
      picker.classList.add('selected')
      onPick(file)
    })
    const clear = () => {
      picker.classList.remove('selected')
      preview.hidden = true
      input.value = ''
    }
    return { picker, clear }
  }

  async function renderForm() {
    const list = await loadPresets().catch(() => [] as Preset[])

    // 고른 방법: 사진 파일 또는 기본 캐릭터 id. 둘 중 하나만 고를 수 있다
    let choice: { kind: 'photo'; file: File } | { kind: 'preset'; id: PresetId } | null = null

    const photo = photoPicker('사진으로 나를 닮은 캐릭터 만들기', (file) => {
      choice = { kind: 'photo', file }
      presetGroup.querySelectorAll('.preset').forEach((b) => b.setAttribute('aria-pressed', 'false'))
    })
    const name = h('input', { type: 'text', maxlength: String(MAX_NAME), placeholder: '이름', required: true })
    const dialogue = h('textarea', {
      maxlength: String(MAX_DIALOGUE),
      rows: '3',
      placeholder: '축하 메시지 (캐릭터 말풍선에 나와요)',
      required: true,
    })
    const error = h('p', { class: 'error', role: 'alert' })
    const submit = h('button', { type: 'submit', class: 'primary' }, '입장하기')

    const presetGroup = presetButtons(list, (id, button) => {
      choice = { kind: 'preset', id }
      presetGroup.querySelectorAll('.preset').forEach((b) => b.setAttribute('aria-pressed', String(b === button)))
      photo.clear()
    })

    const form = h(
      'form',
      { class: 'form' },
      name,
      dialogue,
      h('p', { class: 'form-label' }, '캐릭터 고르기'),
      photo.picker,
      ...(list.length ? [h('p', { class: 'form-hint' }, '또는 사진 없이 기본 캐릭터로'), presetGroup] : []),
      error,
      submit,
    )
    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      if (!choice) {
        error.textContent = '사진을 올리거나 기본 캐릭터를 골라 주세요.'
        return
      }
      submit.disabled = true
      error.textContent = ''
      const input = { name: name.value.trim(), dialogue: dialogue.value.trim() }
      try {
        const me =
          choice.kind === 'photo'
            ? await api.createCharacter({ ...input, photo: await shrinkPhoto(choice.file) })
            : await api.createPresetCharacter({ ...input, preset: choice.id })
        show(me)
      } catch (err) {
        error.textContent = err instanceof ApiError ? err.message : '다시 시도해 주세요.'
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
    let selected: number | null = null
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
    const error = h('p', { class: 'error', role: 'alert' })

    confirm.addEventListener('click', async () => {
      if (selected === null) return
      confirm.disabled = true
      try {
        show(await api.choose(selected))
      } catch (err) {
        error.textContent = err instanceof ApiError ? err.message : '다시 시도해 주세요.'
        show(await api.getMyCharacter())
      }
    })

    render(h('h2', {}, '마음에 드는 캐릭터를 골라 주세요'), grid, error, confirm)
  }

  /**
   * 만들기에 실패했을 때. 이유에 따라 안내가 다르다.
   * - 사진 거절: 같은 사진은 소용없어서 다른 사진을 골라야 다시 만들 수 있다
   * - 일시적 오류: 같은 사진으로 다시 시도 (원하면 다른 사진으로 바꿀 수도 있다)
   * 다시 만들기는 기기당 2번까지. 아래에는 언제나 기본 캐릭터로 입장하는 길을 남겨 둔다 (이름과 메시지는 그대로)
   */
  async function renderFailed(me: MyCharacter) {
    const list = await loadPresets().catch(() => [] as Preset[])
    const rejected = me.failureReason === 'photo_rejected'
    const spriteStage = me.imageUrl !== null // 후보를 이미 골랐으면 걷기 시트만 다시 만든다 (사진 필요 없음)
    const error = h('p', { class: 'error', role: 'alert' })
    const content: Node[] = [
      h('h2', {}, '캐릭터를 만들지 못했어요'),
      h(
        'p',
        { class: 'muted' },
        rejected
          ? '이 사진으로는 캐릭터를 만들 수 없었어요. 얼굴이 잘 보이는 다른 사진으로 다시 만들어 주세요.'
          : '잠시 문제가 생겼어요. 다시 시도해 주세요.',
      ),
    ]

    let newPhoto: File | null = null
    if (me.retriesLeft > 0) {
      const retry = h('button', { type: 'button', class: 'primary', disabled: rejected }, '')
      const updateLabel = () => {
        const action = newPhoto ? '이 사진으로 다시 만들기' : rejected ? '다른 사진으로 다시 만들기' : '다시 시도하기'
        retry.textContent = `${action} (${me.retriesLeft}번 남음)`
      }
      if (!spriteStage) {
        const photo = photoPicker(rejected ? '다른 사진 고르기' : '다른 사진으로 바꾸기 (선택)', (file) => {
          newPhoto = file
          retry.disabled = false
          updateLabel()
        })
        content.push(photo.picker)
      }
      updateLabel()
      retry.addEventListener('click', async () => {
        retry.disabled = true
        error.textContent = ''
        try {
          show(await api.retry(newPhoto ? await shrinkPhoto(newPhoto) : undefined))
        } catch (err) {
          error.textContent = err instanceof ApiError ? err.message : '다시 시도해 주세요.'
          retry.disabled = false
        }
      })
      content.push(retry)
    } else {
      content.push(h('p', { class: 'muted' }, '다시 만들기를 모두 사용했어요.'))
    }

    if (list.length) {
      const group = presetButtons(list, async (id) => {
        group.querySelectorAll('button').forEach((b) => (b.disabled = true))
        error.textContent = ''
        try {
          show(await api.replaceFailedWithPreset(id))
        } catch (err) {
          error.textContent = err instanceof ApiError ? err.message : '다시 시도해 주세요.'
          group.querySelectorAll('button').forEach((b) => (b.disabled = false))
        }
      })
      content.push(h('p', { class: 'form-hint' }, '또는 기본 캐릭터로 바로 입장'), group)
    }
    content.push(error)
    render(...content)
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
