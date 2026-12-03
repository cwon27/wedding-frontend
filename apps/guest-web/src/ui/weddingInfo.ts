import type { Account, ApiClient, GuestbookInfo } from '@wedding/api'
import { copyText, createModal, h } from './dom'
import { icon, type IconName } from './icons'

const KAKAO_KEY = import.meta.env.VITE_KAKAO_MAP_KEY as string | undefined

/** 예식 정보: 일시, 장소(주소 복사 + 카카오 지도), 오시는 길, 마음 전하실 곳. 관리자 화면에서 입력한 값을 보여 준다 */
export function createWeddingInfo(api: ApiClient) {
  const modal = createModal('예식 안내')
  const title = () => h('h2', {}, '💒 예식 안내')

  async function open() {
    modal.show(title(), h('p', { class: 'muted' }, '불러오는 중...'))
    let info: GuestbookInfo
    try {
      info = await api.getGuestbook()
    } catch {
      modal.show(title(), h('p', { class: 'muted' }, '예식 정보를 불러오지 못했어요.'))
      return
    }

    const sections: Node[] = []
    if (info.weddingAt) sections.push(section('예식 일시', h('p', { class: 'info-strong' }, formatDateTime(info.weddingAt))))

    if (info.venueName || info.venueAddress) {
      const place: Node[] = []
      if (info.venueName) place.push(h('p', { class: 'info-strong' }, info.venueName))
      if (info.venueAddress) {
        const copy = copyButton('copy-address', '예식 장소 주소 복사', info.venueAddress)
        place.push(h('p', { class: 'info-address' }, h('span', {}, info.venueAddress, copy)))
        if (KAKAO_KEY) {
          const map = h('div', { class: 'info-map' })
          place.push(map)
          void drawMap(map, info.venueAddress, info.venueName ?? info.venueAddress)
        }
      }
      sections.push(section('예식 장소', ...place))
    }

    const transit = (
      [
        ['subway', '지하철', info.transitSubway],
        ['bus', '버스', info.transitBus],
        ['parking', '주차', info.transitParking],
      ] as [IconName, string, string | null][]
    ).filter(([, , text]) => text)
    if (transit.length) {
      // dl: "아이콘(무엇) - 설명" 짝이라 정의 목록이 뜻에 맞다
      const way = h('dl', { class: 'info-way' })
      for (const [name, label, text] of transit) way.append(h('div', {}, h('dt', {}, icon(name, label)), h('dd', {}, text!)))
      sections.push(section('오시는 길', way))
    }

    const accounts: Node[] = []
    if (info.groomAccounts.length) accounts.push(accountGroup('신랑 측 계좌번호', info.groomAccounts))
    if (info.brideAccounts.length) accounts.push(accountGroup('신부 측 계좌번호', info.brideAccounts))
    if (accounts.length) sections.push(section('마음 전하실 곳', ...accounts))

    modal.show(title(), ...sections) // 제목은 위에 고정, 섹션들은 스크롤 (dom.ts 의 fillPanel)
  }

  return { open }
}

function section(title: string, ...content: Node[]) {
  return h('section', { class: 'info-section' }, h('h3', {}, title), ...content)
}

/** 복사 아이콘 버튼. 누르면 잠깐 체크 표시로 바뀐다 (copyText) */
function copyButton(className: string, label: string, text: string) {
  const button = h('button', { type: 'button', class: className, 'aria-label': label, title: label }, icon('copy'))
  button.addEventListener('click', () => copyText(text, button))
  return button
}

/** 접었다 펴는 계좌 목록 (details/summary 라 JS 없이 열고 닫힌다) */
function accountGroup(title: string, accounts: Account[]) {
  const rows = accounts.map((a) => {
    const copy = copyButton('copy-account', `${a.holder} 계좌번호 복사`, `${a.bank} ${a.number}`)
    return h(
      'div',
      { class: 'account' },
      h('div', {}, h('p', { class: 'account-holder' }, a.holder), h('p', { class: 'account-number' }, `${a.bank} ${a.number}`)),
      copy,
    )
  })
  return h('details', { class: 'accounts' }, h('summary', {}, title), ...rows)
}

/** 2027년 4월 10일 (토) 11:00 (한국 시간 기준) */
function formatDateTime(iso: string) {
  const p = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })
    .formatToParts(new Date(iso))
    .reduce<Record<string, string>>((acc, x) => ({ ...acc, [x.type]: x.value }), {})
  return `${p.year}년 ${p.month}월 ${p.day}일 (${p.weekday}) ${p.hour}:${p.minute}`
}

// ---- 카카오 지도 ----
// 키(VITE_KAKAO_MAP_KEY)가 있을 때만 SDK 를 불러온다. 주소 → 좌표 변환(services 라이브러리) 후 마커를 찍는다.

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    kakao?: any
  }
}

let kakaoReady: Promise<any> | null = null
function loadKakao(): Promise<any> {
  kakaoReady ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(KAKAO_KEY!)}&libraries=services&autoload=false`
    script.onload = () => window.kakao.maps.load(() => resolve(window.kakao))
    script.onerror = reject
    document.head.append(script)
  })
  return kakaoReady
}

async function drawMap(el: HTMLElement, address: string, label: string) {
  try {
    const kakao = await loadKakao()
    new kakao.maps.services.Geocoder().addressSearch(address, (result: any[], status: string) => {
      if (status !== kakao.maps.services.Status.OK || !result.length) {
        el.remove()
        return
      }
      const position = new kakao.maps.LatLng(Number(result[0].y), Number(result[0].x))
      const map = new kakao.maps.Map(el, { center: position, level: 3 })
      new kakao.maps.Marker({ map, position, title: label })
    })
  } catch {
    el.remove() // 지도를 못 불러와도 주소는 보인다
  }
}
