import {
  ApiError,
  CHARACTER_DIALOGUE_MAX_LENGTH,
  CHARACTER_NAME_MAX_LENGTH,
  type ApiClient,
  type Candidate,
  type MyCharacter,
} from '@wedding/api'
import { MY_CHARACTER_POLL_MS } from '../config'
import { fillPanel, h } from './dom'
import { PhotoError, shrinkPhoto } from './photo'

const CANDIDATE_SLOTS = 4

/**
 * 캐릭터 만들기 창. 순서 (예시 방명록과 같은 흐름):
 *   1. 사진 올리기
 *   2. 후보 칸 4개가 바로 뜨고, 서버가 한 장씩 만드는 대로 채워진다 → 마음에 드는 캐릭터 선택
 *   3. 고른 캐릭터를 보며 이름과 축하 메시지 입력 (뒤로 / 생성)
 *   4. 창이 닫히고, 고른 캐릭터가 정원에 "입장 대기 중..." 으로 서 있다가 걷기가 준비되면 걸어 다닌다
 *
 * 화면은 항상 서버의 내 캐릭터 상태로 고른다. 그래서 창을 닫았다 열거나 새로고침해도 이어서 진행된다.
 *
 * @param onChange 내 캐릭터 상태가 바뀔 때 (고름, 완성, 실패). 정원을 다시 불러오는 데 쓴다
 */
export function createCharacterDialog(api: ApiClient, onChange: (me: MyCharacter) => void) {
  const panel = h('div', { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-label': '캐릭터 만들기' })
  const overlay = h('div', { class: 'overlay', hidden: true }, panel)
  // 폰 크기 무대(#app) 안에 띄운다. PC 에서도 창 전체가 아니라 무대만 어둡게 덮는다
  document.querySelector('#app')!.append(overlay)

  /** 마지막으로 받은 내 캐릭터. 없으면 null */
  let me: MyCharacter | null = null
  let pollTimer: number | undefined

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close()
  })

  function close() {
    overlay.hidden = true
  }

  async function open() {
    overlay.hidden = false
    render(h('p', { class: 'muted' }, '불러오는 중...'))
    try {
      me = await api.getMyCharacter()
      show(me)
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NO_CHARACTER') renderPhoto()
      else renderError(e)
    }
    schedulePoll()
  }

  function render(...content: Node[]) {
    fillPanel(panel, close, content)
  }

  /** 서버 상태에 맞는 화면 */
  function show(current: MyCharacter) {
    switch (current.status) {
      case 'pending_candidates':
      case 'choosing':
        renderCandidates(current)
        break
      case 'pending_sprite':
        renderEntering(current)
        break
      case 'complete':
        renderDone(current)
        break
      case 'failed':
        renderFailed(current)
        break
    }
  }

  /**
   * 서버 상태 확인. 후보를 만드는 중이면(창이 열려 있을 때) 칸을 채우려고,
   * 걷기를 준비하는 중이면(창이 닫혀 있어도) 정원의 캐릭터를 바꾸거나 실패를 알리려고 확인한다.
   */
  function schedulePoll() {
    window.clearTimeout(pollTimer)
    const needed =
      me !== null && ((me.status === 'pending_candidates' && !overlay.hidden) || me.status === 'pending_sprite')
    if (!needed) return
    pollTimer = window.setTimeout(async () => {
      try {
        const next = await api.getMyCharacter()
        const changed = next.status !== me?.status
        me = next
        if (changed) onChange(next)
        if (next.status === 'failed' && overlay.hidden) {
          overlay.hidden = false // 정원에서 기다리다 실패하면 알려 준다
          show(next)
        } else if (!overlay.hidden && (changed || next.status === 'pending_candidates')) {
          show(next) // 후보를 만드는 중에는 새로 채워진 칸을 보여 주려고 매번 다시 그린다
        }
      } catch {
        // 일시적인 네트워크 오류는 다음 확인에서 다시 시도
      }
      schedulePoll()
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

  /** 1. 사진 올리기 */
  function renderPhoto() {
    let photoFile: File | null = null
    const error = h('p', { class: 'error', role: 'alert' })
    // 버튼을 막아 두기만 하면 왜 안 눌리는지 모른다 → 늘 누를 수 있게 두고, 사진이 없으면 무엇을 해야 하는지 알려 준다
    const submit = h('button', { type: 'button', class: 'primary' }, '이 사진으로 만들기')
    const picker = photoPicker('얼굴이 잘 보이는 사진 고르기', (file) => {
      photoFile = file
      error.textContent = ''
      picker.classList.remove('invalid')
    })
    submit.addEventListener('click', async () => {
      if (!photoFile) {
        error.textContent = '사진을 선택해 주세요.'
        picker.classList.add('invalid')
        return
      }
      submit.disabled = true
      error.textContent = ''
      try {
        me = await api.createCharacter({ photo: await shrinkPhoto(photoFile) })
        show(me)
        schedulePoll()
      } catch (err) {
        error.textContent = err instanceof ApiError || err instanceof PhotoError ? err.message : '다시 시도해 주세요.'
        submit.disabled = false
      }
    })
    render(
      h('h2', {}, '🎨 캐릭터 만들기'),
      h('p', { class: 'muted' }, '얼굴이 잘 보이는 사진을 올리면 나를 닮은 캐릭터를 만들어 드려요.'),
      picker,
      error,
      submit,
    )
  }

  /**
   * 2. 후보 칸 4개. 만들어진 후보부터 채워지고, 아직인 칸은 "옷 갈아입는 중..." 으로 보여 준다.
   * 다 만들어지면(choosing) 고를 수 있다. AI 가 일부를 거절했으면 남은 후보만 보여 준다.
   */
  function renderCandidates(current: MyCharacter) {
    const choosing = current.status === 'choosing'
    const grid = h('div', { class: 'candidates' })
    for (const candidate of current.candidates) {
      const button = h(
        'button',
        { type: 'button', class: 'candidate', disabled: !choosing },
        h('img', { src: candidate.url, alt: '후보 캐릭터' }),
      )
      button.addEventListener('click', () => renderInfo(current, candidate))
      grid.append(button)
    }
    if (!choosing) {
      for (let i = current.candidates.length; i < CANDIDATE_SLOTS; i++) {
        grid.append(
          h('div', { class: 'candidate loading' }, h('span', {}, '옷 갈아입는 중...'), h('span', { class: 'loading-bar' })),
        )
      }
    }

    const position = current.queuePosition
    const note = choosing
      ? '마음에 드는 캐릭터를 선택해 주세요'
      : position && position > 1
        ? `앞에 ${position - 1}명이 기다리고 있어요`
        : '마음에 드는 캐릭터를 선택해 주세요'
    render(h('h2', {}, '캐릭터 생성 결과'), h('p', { class: 'muted' }, note), grid)
  }

  /** 3. 고른 캐릭터 + 이름과 축하 메시지. "뒤로" 는 후보 화면으로, "생성" 은 서버에 선택을 보낸다 */
  function renderInfo(current: MyCharacter, candidate: Candidate) {
    const name = h('input', {
      type: 'text',
      maxlength: String(CHARACTER_NAME_MAX_LENGTH),
      placeholder: '캐릭터 이름',
      'aria-label': '캐릭터 이름',
    })
    const dialogue = h('textarea', {
      maxlength: String(CHARACTER_DIALOGUE_MAX_LENGTH),
      rows: '2',
      placeholder: '캐릭터 대사 (축하 메시지)',
      'aria-label': '축하 메시지',
    })
    const error = h('p', { class: 'error', role: 'alert' })
    const back = h('button', { type: 'button', class: 'secondary' }, '뒤로')
    const submit = h('button', { type: 'button', class: 'primary' }, '생성')

    // 각 칸: 입력 + 오른쪽 아래 글자 수 (0/10). 입력하면 그 칸의 빨간 테두리와 안내를 지운다
    const fields = [
      { input: name, max: CHARACTER_NAME_MAX_LENGTH, empty: '이름을 입력해 주세요.', long: '이름은' },
      { input: dialogue, max: CHARACTER_DIALOGUE_MAX_LENGTH, empty: '축하 메시지를 입력해 주세요.', long: '축하 메시지는' },
    ].map((f) => {
      const counter = h('span', { class: 'field-counter', 'aria-hidden': 'true' }, `0/${f.max}`)
      f.input.addEventListener('input', () => {
        counter.textContent = `${f.input.value.length}/${f.max}`
        f.input.classList.remove('invalid')
        error.textContent = ''
      })
      return { ...f, view: h('div', { class: 'field' }, f.input, counter) }
    })

    /** 서버와 같은 규칙(앞뒤 공백 뺀 글자 수). 틀린 첫 칸에 안내 + 빨간 테두리 + 커서 */
    const validate = () => {
      for (const f of fields) {
        const value = f.input.value.trim()
        // maxlength 가 있어도 한글 조합 중에는 한 글자 넘게 들어갈 수 있어서 길이도 다시 본다
        const message = !value ? f.empty : value.length > f.max ? `${f.long} ${f.max}자까지 쓸 수 있어요.` : ''
        if (message) {
          error.textContent = message
          f.input.classList.add('invalid')
          f.input.focus()
          return false
        }
      }
      return true
    }

    back.addEventListener('click', () => renderCandidates(current))
    submit.addEventListener('click', async () => {
      if (!validate()) return
      submit.disabled = true
      error.textContent = ''
      try {
        me = await api.choose(candidate.id, name.value.trim(), dialogue.value.trim())
        close() // 4. 정원에서 "입장 대기 중..." 으로 기다린다
        onChange(me)
        schedulePoll()
      } catch (err) {
        error.textContent = err instanceof ApiError || err instanceof PhotoError ? err.message : '다시 시도해 주세요.'
        submit.disabled = false
      }
    })

    render(
      h('h2', {}, '캐릭터 정보 입력'),
      h('p', { class: 'muted' }, '캐릭터 이름과 말풍선 대사를 입력해 주세요'),
      h('img', { class: 'chosen-image', src: candidate.url, alt: '고른 캐릭터' }),
      h('div', { class: 'form' }, ...fields.map((f) => f.view)),
      error,
      h('div', { class: 'button-row' }, back, submit),
    )
  }

  /** 고른 뒤 걷기를 준비하는 동안 창을 다시 열었을 때 */
  function renderEntering(current: MyCharacter) {
    const go = h('button', { type: 'button', class: 'primary' }, '정원으로 가기')
    go.addEventListener('click', close)
    render(
      h('h2', {}, '정원에 입장하는 중이에요'),
      h('img', { class: 'done-image', src: current.imageUrl ?? '', alt: '내 캐릭터' }),
      h('p', { class: 'muted' }, '조금만 기다리면 걸어 다니기 시작해요.'),
      go,
    )
  }

  /**
   * 만들기에 실패했을 때. 이유에 따라 안내가 다르다.
   * - 사진 거절: 같은 사진은 소용없어서 다른 사진을 골라야 다시 만들 수 있다
   * - 일시적 오류: 잠시 후 같은 사진으로 다시 시도 (원하면 다른 사진으로 바꿀 수도 있다)
   * 다시 만들기는 기기당 5번까지지만 남은 횟수는 보여 주지 않는다 (다 쓰면 서버가 안내 문구를 준다).
   */
  function renderFailed(current: MyCharacter) {
    const rejected = current.failureReason === 'photo_rejected'
    const spriteStage = current.imageUrl !== null // 후보를 이미 골랐으면 걷기 시트만 다시 만든다 (사진 필요 없음)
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

    if (current.retriesLeft > 0) {
      let newPhoto: File | null = null
      const retry = h('button', { type: 'button', class: 'primary', disabled: rejected }, '')
      const updateLabel = () => {
        retry.textContent = newPhoto ? '이 사진으로 다시 만들기' : rejected ? '다른 사진으로 다시 만들기' : '다시 시도하기'
      }
      if (!spriteStage) {
        content.push(
          photoPicker(rejected ? '다른 사진 고르기' : '다른 사진으로 바꾸기 (선택)', (file) => {
            newPhoto = file
            retry.disabled = false
            updateLabel()
          }),
        )
      }
      updateLabel()
      retry.addEventListener('click', async () => {
        retry.disabled = true
        error.textContent = ''
        try {
          me = await api.retry(newPhoto ? await shrinkPhoto(newPhoto) : undefined)
          if (me.status === 'pending_sprite') {
            close() // 걷기 시트만 다시 만든다: 정원에서 다시 "입장 대기 중..." 으로 기다린다
            onChange(me)
          } else {
            show(me) // 후보부터 다시: 후보 칸이 다시 채워지는 화면
          }
          schedulePoll()
        } catch (err) {
          error.textContent = err instanceof ApiError || err instanceof PhotoError ? err.message : '다시 시도해 주세요.'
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

  function renderDone(current: MyCharacter) {
    const go = h('button', { type: 'button', class: 'primary' }, '정원으로 가기')
    go.addEventListener('click', close)
    render(
      h('h2', {}, `${current.name}님의 캐릭터가 입장했어요!`),
      h('img', { class: 'done-image', src: current.imageUrl ?? '', alt: '내 캐릭터' }),
      h('p', { class: 'muted' }, `“${current.dialogue}”`),
      go,
    )
  }

  function renderError(e: unknown) {
    render(h('h2', {}, '문제가 생겼어요'), h('p', { class: 'muted' }, e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.'))
  }

  /**
   * 페이지를 열 때 한 번: 내 캐릭터가 정원에서 "입장 대기 중" 이면 (새로고침한 경우 등)
   * 창을 열지 않아도 완성·실패를 계속 확인한다.
   */
  async function resume() {
    try {
      me = await api.getMyCharacter()
      schedulePoll()
    } catch {
      // 아직 캐릭터가 없거나 네트워크 오류: 창을 열 때 다시 확인한다
    }
  }

  return { open, close, resume }
}
