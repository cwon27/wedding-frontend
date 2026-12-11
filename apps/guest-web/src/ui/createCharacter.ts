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
import { showToast } from './toast'

/** 서버가 만드는 후보 수 (백엔드 CandidateGenerator.CANDIDATE_COUNT). 만드는 동안 보여 줄 칸 수 */
const CANDIDATE_COUNT = 2

/** 서버의 AI 작업 자리가 다 찼을 때 만들기 창 대신 띄우는 안내 */
const BUSY_MESSAGE = '다른 하객이 먼저 캐릭터를 만들고 있어요.\n잠시 후 다시 눌러 주세요!'
/** 하객 인원(200명)이 다 찼을 때 만들기 창 대신 띄우는 안내 */
const FULL_MESSAGE = '하객 자리가 모두 찼어요.\n더 이상 캐릭터를 만들 수 없어요.'

/**
 * 사진 고르기 화면의 동의. 필수 두 개가 없으면 만들 수 없다 (서버도 한 번 더 확인).
 * 포트폴리오는 선택이라 미리 체크해 두지 않는다 (선택 동의를 기본으로 켜 두면 동의를 받은 것으로 보기 어렵다).
 */
const CONSENTS = [
  {
    key: 'privacy',
    label: '[필수] 개인정보 수집·이용 동의',
    required: true,
    detail:
      '사진·이름·메시지를 캐릭터 제작과 방명록 표시에 사용해요. 사진은 캐릭터를 만든 직후 삭제돼요. 포트폴리오 활용에 동의하지 않으면 캐릭터와 메시지는 2027년 5월 1일에 삭제돼요.',
  },
  {
    key: 'overseas',
    label: '[필수] 국외 이전 동의 (Google Gemini)',
    required: true,
    detail: '캐릭터를 만들기 위해 사진을 Google(미국)의 AI 서비스로 보내요. AI 학습에는 쓰이지 않아요.',
  },
  {
    key: 'portfolio',
    label: '[선택] 포트폴리오 활용 동의',
    required: false,
    detail:
      '만들어진 캐릭터와 방명록 화면(이름·메시지 포함)을 제작자 포트폴리오에 쓸 수 있어요. 동의하면 2027년 5월 1일 이후에도 포트폴리오용으로 보관돼요. 원본 사진은 이미 삭제되어 쓰이지 않아요. 동의하지 않아도 캐릭터는 똑같이 만들 수 있어요.',
  },
] as const

/**
 * 캐릭터 만들기 창. 순서:
 *   1. 사진 올리기
 *   2. 후보 2장을 만드는 동안 칸마다 "캐릭터로 변신 중..." — 먼저 된 장부터 보인다
 *   3. 마음에 드는 캐릭터를 고르고 이름과 축하 메시지 입력 → 생성
 *   4. 창이 닫히고, 캐릭터가 정원에 "입장 대기 중..." 으로 서 있다가 걷기가 준비되면 걸어 다닌다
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

  /**
   * 창 열기. 아직 캐릭터가 없는 하객은 서버의 AI 작업 자리가 남았을 때만 연다 — 다 찼으면(동시에 3개) 창 대신 안내만.
   * 이미 만들고 있거나 만든 하객은 상관없이 연다 (진행 상황을 봐야 하니까).
   * 창을 띄우기 전에 서버에 먼저 물어서, 열렸다가 바로 닫히는 일이 없게 한다.
   */
  async function open() {
    let current: MyCharacter | null = null
    try {
      current = await api.getMyCharacter()
    } catch (e) {
      if (!(e instanceof ApiError && e.code === 'NO_CHARACTER')) {
        overlay.hidden = false
        renderError(e)
        return
      }
    }
    // 아직 캐릭터가 없는 하객만 묻는다 (이미 만들고 있거나 만든 하객은 진행 상황을 봐야 해서 그대로 연다)
    if (current === null) {
      const capacity = await api
        .getCapacity()
        .catch(() => ({ busy: false, full: false })) // 확인을 못 하면 막지 않는다 (사진을 보낼 때 서버가 한 번 더 막는다)
      // 인원이 다 찼으면 기다려도 소용없어서 "잠시 후" 보다 먼저 본다
      if (capacity.full) {
        showToast(FULL_MESSAGE)
        return
      }
      if (capacity.busy) {
        showToast(BUSY_MESSAGE)
        return
      }
    }
    me = current
    overlay.hidden = false
    if (current) show(current)
    else renderPhoto()
    schedulePoll()
  }

  function render(...content: Node[]) {
    fillPanel(panel, close, content)
  }

  /** 서버 상태에 맞는 화면 */
  function show(current: MyCharacter) {
    // 관리자가 삭제한 캐릭터: 진행 단계와 상관없이 안내만 (정원에서도 이미 빠져 있다)
    if (current.deleted) {
      renderRemoved()
      return
    }
    switch (current.status) {
      case 'pending_candidates':
        renderMaking(current)
        break
      case 'choosing':
        if (current.candidates.length > 0) renderInfo(current.candidates)
        else renderMaking(current)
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
      me !== null &&
      !me.deleted && // 삭제된 캐릭터는 더 기다릴 것이 없다
      ((me.status === 'pending_candidates' && !overlay.hidden) || me.status === 'pending_sprite')
    if (!needed) return
    pollTimer = window.setTimeout(async () => {
      try {
        const next = await api.getMyCharacter()
        const changed = next.status !== me?.status
        me = next
        if (changed || next.deleted) onChange(next)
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

  /**
   * 사진 고르기 주의사항. AI 가 사진 속 사람을 그대로 옮기기 때문에 사진에 따라 결과가 크게 달라진다
   * (여러 명이면 엉뚱한 사람, 얼굴이 작거나 흐리면 덜 닮음, 전신이 아니면 옷을 지어냄).
   */
  function photoTips() {
    const tips = [
      '나 혼자 나온 사진',
      '되도록 전신이 나온 사진',
      '얼굴이 잘 보이는 사진',
      '너무 흐리거나 어둡지 않은 사진',
      '본인 사진만 사용해 주세요 (다른 사람 사진은 안 돼요)',
      '만 14세 미만 아이 사진은 보호자가 직접 만들어 주세요',
    ]
    return h(
      'div',
      { class: 'photo-tips' },
      h('p', { class: 'photo-tips-title' }, '이런 사진이 좋아요'),
      h('ul', {}, ...tips.map((tip) => h('li', {}, tip))),
      h('p', { class: 'photo-tips-note' }, '올린 사진은 캐릭터를 만든 직후 바로 삭제돼요.'),
    )
  }

  /** 동의 체크박스들 + 전체 동의. 각 항목은 "보기" 를 누르면 내용이 펼쳐진다 */
  function consentBox() {
    const boxes = CONSENTS.map((c) => {
      const input = h('input', { type: 'checkbox' })
      // 문장마다 줄을 바꿔 읽기 쉽게 (마침표 뒤 공백 → 줄바꿈, CSS white-space: pre-line)
      const detail = h('p', { class: 'consent-detail', hidden: true }, c.detail.replace(/\.\s+/g, '.\n'))
      const toggle = h('button', { type: 'button', class: 'consent-toggle' }, '보기')
      toggle.addEventListener('click', () => {
        detail.hidden = !detail.hidden
        toggle.textContent = detail.hidden ? '보기' : '닫기'
      })
      const row = h('div', { class: 'consent-row' }, h('label', {}, input, h('span', {}, c.label)), toggle)
      return { ...c, input, view: h('div', { class: 'consent' }, row, detail) }
    })
    const all = h('input', { type: 'checkbox' })
    const sync = () => {
      all.checked = boxes.every((b) => b.input.checked)
      view.classList.remove('invalid')
    }
    all.addEventListener('change', () => {
      for (const b of boxes) b.input.checked = all.checked
      sync()
    })
    for (const b of boxes) b.input.addEventListener('change', sync)
    const view = h(
      'div',
      { class: 'consents' },
      h('label', { class: 'consent-all' }, all, h('span', {}, '전체 동의')),
      ...boxes.map((b) => b.view),
    )
    const checked = (key: string) => boxes.find((b) => b.key === key)!.input.checked
    return {
      view,
      /** 필수 동의를 다 했는지 */
      requiredOk: () => boxes.every((b) => !b.required || b.input.checked),
      value: () => ({ privacy: checked('privacy'), overseas: checked('overseas'), portfolio: checked('portfolio') }),
    }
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
    const consents = consentBox()
    submit.addEventListener('click', async () => {
      if (!photoFile) {
        error.textContent = '사진을 선택해 주세요.'
        picker.classList.add('invalid')
        return
      }
      if (!consents.requiredOk()) {
        error.textContent = '필수 동의 항목에 체크해 주세요.'
        consents.view.classList.add('invalid')
        return
      }
      submit.disabled = true
      error.textContent = ''
      try {
        me = await api.createCharacter({ photo: await shrinkPhoto(photoFile), consent: consents.value() })
        show(me)
        schedulePoll()
      } catch (err) {
        error.textContent = err instanceof ApiError || err instanceof PhotoError ? err.message : '다시 시도해 주세요.'
        submit.disabled = false
      }
    })
    render(
      h('h2', {}, '🎨 캐릭터 만들기'),
      h('p', { class: 'muted' }, '사진을 올리면 나를 닮은 캐릭터를 만들어 드려요.'),
      photoTips(),
      picker,
      consents.view,
      error,
      submit,
    )
  }

  /** 2. 캐릭터를 만드는 중. 다 된 후보는 그림을, 아직인 칸은 "캐릭터로 변신 중..." + 움직이는 막대를 보여 준다 */
  function renderMaking(current: MyCharacter) {
    const ready = current.candidates.slice(0, CANDIDATE_COUNT)
    const slot = h(
      'div',
      { class: 'candidates' },
      ...ready.map((c) => h('div', { class: 'candidate' }, h('img', { src: c.url, alt: '만들어진 캐릭터' }))),
      ...Array.from({ length: CANDIDATE_COUNT - ready.length }, () =>
        h('div', { class: 'candidate loading' }, h('span', {}, '캐릭터로 변신 중...'), h('span', { class: 'loading-bar' })),
      ),
    )
    const position = current.queuePosition
    const note = position && position > 1 ? `앞에 ${position - 1}명이 기다리고 있어요` : '나를 닮은 캐릭터를 만들고 있어요'
    render(h('h2', {}, '캐릭터 만드는 중'), h('p', { class: 'muted' }, note), slot)
  }

  /**
   * 3. 후보 고르기 + 이름과 축하 메시지를 한 화면에서. "생성" 은 서버에 고른 캐릭터와 이름·메시지를 보낸다.
   * 미리 골라 두지 않는다 — 두 장이라는 걸 모르고 첫 장으로 넘어가지 않게. 한 장뿐이면(나머지가 실패) 고를 것이 없어 바로 쓴다
   */
  function renderInfo(candidates: Candidate[]) {
    let chosenId = candidates.length === 1 ? candidates[0].id : null
    const choices = candidates.map((c, i) => {
      const button = h(
        'button',
        { type: 'button', class: 'candidate', 'aria-pressed': 'false', 'aria-label': `${i + 1}번 캐릭터 고르기` },
        h('img', { src: c.url, alt: '' }),
      )
      button.addEventListener('click', () => {
        chosenId = c.id
        for (const other of choices) other.setAttribute('aria-pressed', String(other === button))
        picture.classList.remove('invalid')
        error.textContent = ''
      })
      return button
    })
    const picture =
      candidates.length === 1
        ? h('img', { class: 'chosen-image', src: candidates[0].url, alt: '내 캐릭터' })
        : h('div', { class: 'candidates', role: 'group', 'aria-label': '캐릭터 고르기' }, ...choices)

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
      if (chosenId === null) {
        error.textContent = '마음에 드는 캐릭터를 골라 주세요.'
        picture.classList.add('invalid')
        picture.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        return false
      }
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

    submit.addEventListener('click', async () => {
      if (!validate() || chosenId === null) return
      submit.disabled = true
      error.textContent = ''
      try {
        me = await api.choose(chosenId, name.value.trim(), dialogue.value.trim())
        close() // 4. 정원에서 "입장 대기 중..." 으로 기다린다
        onChange(me)
        schedulePoll()
      } catch (err) {
        error.textContent = err instanceof ApiError || err instanceof PhotoError ? err.message : '다시 시도해 주세요.'
        submit.disabled = false
      }
    })

    render(
      h('h2', {}, '캐릭터가 완성됐어요!'),
      h(
        'p',
        { class: 'muted' },
        candidates.length === 1 ? '캐릭터 이름과 말풍선 대사를 입력해 주세요' : '마음에 드는 캐릭터를 고르고, 이름과 말풍선 대사를 입력해 주세요',
      ),
      picture,
      h('div', { class: 'form' }, ...fields.map((f) => f.view)),
      error,
      submit,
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
   * - 일시적 오류인데 사진이 이미 지워짐(실패 후 1시간, hasPhoto 가 아님): 처음부터 사진을 다시 고르게 한다
   *   (예전에는 "다시 시도하기" 를 눌러야 그제야 "사진을 선택해 주세요" 가 떴다)
   * 다시 만들기는 기기당 5번까지지만 남은 횟수는 보여 주지 않는다 (다 쓰면 서버가 안내 문구를 준다).
   */
  function renderFailed(current: MyCharacter) {
    const rejected = current.failureReason === 'photo_rejected'
    // AI 를 지금 쓸 수 없다 (크레딧 소진 등): 하객 잘못이 아니라 서버가 횟수를 깎지 않고, 다 썼어도 다시 시도할 수 있다
    const unavailable = current.failureReason === 'ai_unavailable'
    const spriteStage = current.imageUrl !== null // 후보를 이미 골랐으면 걷기 시트만 다시 만든다 (사진 필요 없음)
    const photoGone = !rejected && !spriteStage && !current.hasPhoto // 개인정보 보호로 사진이 지워져 새 사진이 필요
    const needPhoto = rejected || photoGone
    const error = h('p', { class: 'error', role: 'alert' })
    const content: Node[] = [
      h('h2', {}, '캐릭터를 만들지 못했어요'),
      h(
        'p',
        { class: 'muted' },
        rejected
          ? '이 사진으로는 캐릭터를 만들 수 없었어요. 얼굴이 잘 보이는 다른 사진으로 다시 만들어 주세요.'
          : unavailable && !photoGone
            ? '지금은 캐릭터를 만들 수 없어요. 잠시 후 다시 시도해 주세요.'
            : photoGone
            ? '잠시 문제가 생겼어요. 올렸던 사진은 개인정보 보호를 위해 지워졌어요. 사진을 다시 골라 주세요.'
            : '잠시 문제가 생겼어요. 잠시 후 다시 시도해 주세요.',
      ),
    ]

    if (current.retriesLeft > 0 || unavailable) {
      let newPhoto: File | null = null
      const retry = h('button', { type: 'button', class: 'primary', disabled: needPhoto }, '')
      const updateLabel = () => {
        retry.textContent = newPhoto
          ? '이 사진으로 다시 만들기'
          : rejected
            ? '다른 사진으로 다시 만들기'
            : photoGone
              ? '사진을 고르면 다시 만들 수 있어요'
              : '다시 시도하기'
      }
      if (!spriteStage) {
        content.push(
          photoPicker(rejected ? '다른 사진 고르기' : photoGone ? '사진 다시 고르기' : '다른 사진으로 바꾸기 (선택)', (file) => {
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
            show(me) // 캐릭터부터 다시: "캐릭터로 변신 중..." 화면
          }
          schedulePoll()
        } catch (err) {
          error.textContent = err instanceof ApiError || err instanceof PhotoError ? err.message : '다시 시도해 주세요.'
          retry.disabled = false
        }
      })
      content.push(retry)
    } else {
      content.push(h('p', { class: 'muted removed-note' }, '다시 만들기를 모두 사용했어요.\n캐릭터 생성은 신랑·신부에게 문의해주세요.'))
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

  /** 관리자가 삭제해 정원에서 내려간 캐릭터. 기기당 캐릭터가 1개라 새로 만들 수는 없다 */
  function renderRemoved() {
    const ok = h('button', { type: 'button', class: 'primary' }, '확인')
    ok.addEventListener('click', close)
    render(h('h2', {}, '캐릭터 안내'), h('p', { class: 'muted removed-note' }, '이 캐릭터는 정원에서 내려졌어요.\n궁금한 점은 신랑·신부에게 문의해주세요.'), ok)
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
