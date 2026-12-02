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
 * 캐릭터는 사진으로만 만든다. 실패하면 이유에 맞게 안내하고 다시 시도하게 한다 (기기당 5번).
 */
export function createCharacterDialog(api: ApiClient, onComplete: (character: MyCharacter) => void) {
  const panel = h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': '캐릭터 만들기' })
  const overlay = h('div', { class: 'overlay', hidden: true }, panel)
  document.body.append(overlay)

  let pollTimer: number | undefined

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
        renderFailed(me)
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

  /** 사진 고르기 칸 (미리보기 포함). 고르면 onPick 이 불린다 */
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
    return picker
  }

  async function renderForm() {
    let photoFile: File | null = null
    const photo = photoPicker('얼굴이 잘 보이는 사진 고르기', (file) => {
      photoFile = file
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

    const form = h(
      'form',
      { class: 'form' },
      name,
      dialogue,
      h('p', { class: 'form-label' }, '내 사진'),
      photo,
      error,
      submit,
    )
    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      if (!photoFile) {
        error.textContent = '사진을 골라 주세요.'
        return
      }
      submit.disabled = true
      error.textContent = ''
      const input = { name: name.value.trim(), dialogue: dialogue.value.trim() }
      try {
        show(await api.createCharacter({ ...input, photo: await shrinkPhoto(photoFile) }))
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
   * - 일시적 오류: 잠시 후 같은 사진으로 다시 시도 (원하면 다른 사진으로 바꿀 수도 있다)
   * 다시 만들기는 기기당 5번까지 (이름과 메시지는 처음 입력한 그대로).
   */
  function renderFailed(me: MyCharacter) {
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
          : '잠시 문제가 생겼어요. 잠시 후 다시 시도해 주세요.',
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
        content.push(photo)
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
