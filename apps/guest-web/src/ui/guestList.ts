import type { ApiClient, Character } from '@wedding/api'
import { createModal, h } from './dom'
import { icon } from './icons'

const TITLE = '📖 방명록 목록'

/** 정원에 나온 하객(이름을 쓰고 캐릭터를 고른 사람)만. 정원(guests.ts)의 기준과 같다 */
const isListed = (c: Character) => !c.deleted && c.name !== null && (c.status === 'complete' || c.status === 'pending_sprite')

/**
 * 검색: 이름이나 메시지에 검색어가 들어 있으면 (SQL 의 LIKE '%검색어%' 와 같은 부분 일치). 대소문자, 앞뒤 공백은 무시.
 * 서버에 묻지 않고 이미 받은 목록에서 거른다 — 하객은 최대 200명이고 목록을 열 때 전부 받아 두므로,
 * 글자를 칠 때마다 요청을 보내는 것보다 빠르고(기다림 없음) 서버·DB 에 부담이 없다. 예시 방명록도 같은 방식이다
 */
export const matches = (c: Character, query: string) => {
  const q = query.trim().toLowerCase()
  if (q === '') return true
  return (c.name ?? '').toLowerCase().includes(q) || (c.dialogue ?? '').toLowerCase().includes(q)
}

/**
 * 방명록 목록: 하객 캐릭터, 이름, 축하 메시지를 최신순으로. 위에 검색 칸 (치는 대로 바로 걸러짐).
 * @param onSelect 하객을 누르면 — 정원의 그 하객에게 간다 (app 이 목록을 닫고 스크롤한다)
 */
export function createGuestList(api: ApiClient, onSelect: (id: string) => void) {
  const modal = createModal('방명록 목록')
  // 검색 결과가 적거나, 하객이 없거나, 불러오는 중이어도 창 높이가 줄지 않게 (style.css 의 .guest-list-panel)
  modal.panel.classList.add('guest-list-panel')

  async function open() {
    modal.show(h('h2', {}, TITLE), h('p', { class: 'muted' }, '불러오는 중...'))
    let guests: Character[]
    try {
      // 열 때마다 새로 받는다. 정원 폴링과 따로 두어 목록이 항상 최신이다
      guests = (await api.getCharacters()).characters.filter(isListed)
    } catch {
      modal.show(h('h2', {}, TITLE), h('p', { class: 'muted' }, '목록을 불러오지 못했어요.'))
      return
    }
    if (guests.length === 0) {
      modal.show(h('h2', {}, TITLE), h('p', { class: 'muted' }, '아직 남겨진 축하가 없어요. 첫 번째 하객이 되어 주세요!'))
      return
    }
    guests.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

    // 하객마다 한 줄을 한 번만 만들어 두고, 검색할 때는 숨기기만 한다 (그림을 다시 받지 않게)
    const entries = guests.map((g) => {
      // 하객 입력(이름, 메시지)은 h() 의 문자열 자식 = textContent 로만 넣는다
      const entry = h(
        'button',
        { type: 'button', class: 'guest-entry', 'aria-label': `${g.name ?? ''} 하객에게 가기` },
        g.imageUrl ? h('img', { src: g.imageUrl, alt: '', loading: 'lazy' }) : h('span', {}),
        h('div', {}, h('p', { class: 'guest-name' }, g.name ?? ''), h('p', { class: 'guest-message' }, g.dialogue ?? '')),
      )
      entry.addEventListener('click', () => onSelect(g.id))
      return { guest: g, item: h('li', {}, entry) }
    })
    const list = h('ul', { class: 'guest-list' }, ...entries.map((e) => e.item))
    const count = h('p', { class: 'muted' })
    const empty = h('p', { class: 'muted guest-empty', hidden: true }, '찾는 하객이 없어요.')

    const input = h('input', {
      type: 'search',
      class: 'guest-search-input',
      placeholder: '이름이나 방명록을 검색해 보세요',
      'aria-label': '이름이나 방명록 검색',
      enterkeyhint: 'search',
    })
    const clear = h('button', { type: 'button', class: 'guest-search-clear', 'aria-label': '검색어 지우기', hidden: true }, icon('close'))
    const filter = () => {
      let shown = 0
      for (const { guest, item } of entries) {
        const hit = matches(guest, input.value)
        item.hidden = !hit
        if (hit) shown++
      }
      clear.hidden = input.value === ''
      empty.hidden = shown > 0
      count.textContent = input.value.trim() === ''
        ? `${guests.length}명의 하객이 축하를 남겼어요`
        : `${guests.length}명 중 ${shown}명`
    }
    // input: 글자를 칠 때마다 (한글 조합 중에도) 바로 거른다 — 검색 버튼 없음
    input.addEventListener('input', filter)
    clear.addEventListener('click', () => {
      input.value = ''
      filter()
      input.focus()
    })
    filter()

    const search = h('div', { class: 'guest-search' }, icon('search'), input, clear)
    modal.show(h('h2', {}, TITLE), search, count, list, empty)
  }

  return { open, close: modal.close }
}
