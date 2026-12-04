import type { ApiClient, Character } from '@wedding/api'
import { createModal, h } from './dom'

const TITLE = '📖 방명록 목록'

/** 정원에 나온 하객(이름을 쓰고 캐릭터를 고른 사람)만. 정원(guests.ts)의 기준과 같다 */
const isListed = (c: Character) => !c.deleted && c.name !== null && (c.status === 'complete' || c.status === 'pending_sprite')

/** 방명록 목록: 하객 캐릭터, 이름, 축하 메시지를 최신순으로 */
export function createGuestList(api: ApiClient) {
  const modal = createModal('방명록 목록')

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
    const list = h('ul', { class: 'guest-list' })
    for (const g of guests) {
      // 하객 입력(이름, 메시지)은 h() 의 문자열 자식 = textContent 로만 넣는다
      list.append(
        h(
          'li',
          { class: 'guest-entry' },
          g.imageUrl ? h('img', { src: g.imageUrl, alt: '', loading: 'lazy' }) : h('span', {}),
          h('div', {}, h('p', { class: 'guest-name' }, g.name ?? ''), h('p', { class: 'guest-message' }, g.dialogue ?? '')),
        ),
      )
    }
    modal.show(h('h2', {}, TITLE), h('p', { class: 'muted' }, `${guests.length}명의 하객이 축하를 남겼어요`), list)
  }

  return { open }
}
