import { Application, Container } from 'pixi.js'
import { createApiClient } from '@wedding/api'
import { enableAutoReload } from './autoReload'
import {
  BACKGROUND_SOURCE_WIDTH,
  CHARACTER_SIZE_RATIO,
  COUPLE_FIRST_TALK_MS,
  GUESTS_PER_REPEAT,
  MIN_BACKGROUND_REPEATS,
  SYNC_INTERVAL_MS,
  WALK_AREA,
} from './config'
import { createBackground } from './scene/background'
import { loadBubbleArt } from './scene/bubble'
import { CoupleLayer } from './scene/couple'
import { GuestLayer } from './scene/guests'
import type { WalkArea } from './scene/guest'
import { enableVerticalScroll } from './scene/scroll'
import { createCharacterDialog } from './ui/createCharacter'
import { h, watchOverlays } from './ui/dom'
import { createGallery } from './ui/gallery'
import { createGuestList } from './ui/guestList'
import { showIntro } from './ui/intro'
import { showToast } from './ui/toast'
import { createWeddingInfo } from './ui/weddingInfo'

/** 캐릭터 만들기를 열었는지 (임시 스위치, 위 createButton 참고) */
const CHARACTER_CREATION_OPEN = import.meta.env.VITE_CHARACTER_CREATION === 'open'

const api = createApiClient(import.meta.env.VITE_API_BASE_URL ?? '')

/** 실제 방명록: 입장 화면 → 정원, 캐릭터, 메뉴, 하단 버튼 */
export async function startApp() {
  const root = document.querySelector<HTMLDivElement>('#app')!

  // 입장 화면을 먼저 띄우고, 그 뒤에서 정원을 준비한다 (예식 정보는 날짜·이름 표시용)
  const info = await api.getGuestbook().catch(() => null)
  const intro = showIntro(info)
  // 픽셀 폰트가 받아진 뒤에 캔버스 글자(이름표, 말풍선)를 그려야 기본 글꼴로 그려지지 않는다
  await document.fonts.load('16px "NeoDunggeunmo Pro"').catch(() => undefined)

  const app = new Application()
  await app.init({
    resizeTo: root,
    background: '#141210',
    resolution: window.devicePixelRatio,
    autoDensity: true,
  })
  root.appendChild(app.canvas)
  enableAutoReload(app.canvas)

  // world: 스크롤로 함께 움직이는 것들 (배경, 캐릭터). UI 는 world 밖(HTML)에 둔다
  const world = new Container()
  app.stage.addChild(world)

  // 신랑을 누르면 방명록 목록, 신부를 누르면 웨딩 갤러리가 열려서 신랑·신부보다 먼저 만든다
  const gallery = createGallery(api)
  const guestList = createGuestList(api)
  const weddingInfo = createWeddingInfo(api)
  const [background, , couple] = await Promise.all([
    createBackground(),
    loadBubbleArt(), // 말풍선 그림 (하객·신랑·신부가 말하기 전에)
    CoupleLayer.create({
      names: { groom: info?.groomName ?? '신랑', bride: info?.brideName ?? '신부' },
      messages: { groom: info?.groomMessage ?? null, bride: info?.brideMessage ?? null },
      onGroomTap: () => void guestList.open(),
      onBrideTap: () => void gallery.open(),
    }),
  ])
  const guests = new GuestLayer()
  // 신랑·신부는 단상 위, 하객은 단상 아래에만 다녀서 서로 겹치지 않는다. 하객이 앞(나중)에 그려진다
  world.addChild(background.container, couple.view, guests.view)

  // 화면 px / 배경 원본 px
  const scale = () => app.screen.width / BACKGROUND_SOURCE_WIDTH
  const walkArea = (): WalkArea => ({
    left: WALK_AREA.left,
    right: WALK_AREA.right,
    top: WALK_AREA.top,
    bottom: background.sourceHeight - WALK_AREA.bottomMargin,
  })

  // 하객 수에 맞춰 반복 타일 수를 늘린다
  const repeats = () => Math.max(MIN_BACKGROUND_REPEATS, Math.ceil(guests.count / GUESTS_PER_REPEAT))
  let laidOutRepeats = 0
  const scroll = enableVerticalScroll(app, world, () => background.height)
  const relayout = () => {
    laidOutRepeats = repeats()
    background.layout(app.screen.width, laidOutRepeats)
    scroll.refresh()
  }
  relayout()
  app.renderer.on('resize', relayout)

  app.ticker.add((ticker) => {
    couple.tick(ticker.deltaMS, scale(), app.screen.width * CHARACTER_SIZE_RATIO)
    guests.tick(ticker.deltaMS, walkArea(), scale(), app.screen.width * CHARACTER_SIZE_RATIO)
  })

  // 새 하객 확인: 처음엔 전체, 이후엔 바뀐 캐릭터만
  let cursor: string | null = null
  const sync = async () => {
    try {
      const res = await api.getCharacters(cursor)
      cursor = res.syncCursor ?? cursor
      await guests.apply(res.characters, walkArea())
      if (repeats() !== laidOutRepeats) relayout()
    } catch (e) {
      console.warn('하객 목록을 불러오지 못했어요', e)
    }
  }
  await sync()
  window.setInterval(sync, SYNC_INTERVAL_MS)

  // 내 캐릭터 상태가 바뀌면 (후보를 고름 → 정원에 "입장 대기 중", 완성 → 걷기 시작) 바로 반영한다
  const dialog = createCharacterDialog(api, async (me) => {
    await sync()
    if (me.status === 'complete') guests.say(me.id)
  })
  void dialog.resume()

  // 오른쪽 위 메뉴: 누르면 방명록 목록, 웨딩 갤러리 버튼이 펼쳐진다
  const menuItems = h('div', { class: 'menu-items', hidden: true })
  const menuItem = (label: string, open: () => Promise<void>) => {
    const button = h('button', { type: 'button', class: 'menu-item' }, label)
    button.addEventListener('click', () => {
      menuItems.hidden = true
      menuButton.textContent = '☰'
      void open()
    })
    return button
  }
  menuItems.append(menuItem('📖 방명록 목록', guestList.open), menuItem('📷 웨딩 갤러리', gallery.open))
  const menuButton = h('button', { type: 'button', class: 'menu-button', 'aria-label': '메뉴' }, '☰')
  menuButton.addEventListener('click', () => {
    menuItems.hidden = !menuItems.hidden
    menuButton.textContent = menuItems.hidden ? '☰' : '✕'
  })

  // 하단 버튼 두 개
  const createButton = h('button', { type: 'button', class: 'pixel-button' }, '🎨 내 캐릭터 만들기')
  createButton.addEventListener('click', () => {
    // 임시: 캐릭터 만들기는 개발 중이라 먼저 배포할 때는 안내만 띄운다.
    // 열려면 환경변수 VITE_CHARACTER_CREATION=open (로컬 .env.local, 배포는 Vercel 환경변수)
    if (CHARACTER_CREATION_OPEN) void dialog.open()
    else showToast('캐릭터 만들기는 아직 준비 중이에요!')
  })
  const infoButton = h('button', { type: 'button', class: 'pixel-button' }, '💒 예식 안내')
  infoButton.addEventListener('click', () => void weddingInfo.open())

  root.append(h('div', { class: 'menu' }, menuButton, menuItems), h('div', { class: 'bottom-bar' }, createButton, infoButton))
  watchOverlays(root)
  // 입장하면 아래 버튼 두 개가 서서히 나타난다 (예시 방명록과 같은 0.48초)
  const bottomBar = root.querySelector<HTMLElement>('.bottom-bar')!
  bottomBar.style.opacity = '0' // 입장 화면 뒤에서 먼저 보이지 않게
  intro.ready(() => {
    couple.startTalking(COUPLE_FIRST_TALK_MS) // 들어오고 2초 뒤 신랑부터 말하기 시작
    bottomBar.style.opacity = ''
    bottomBar.classList.add('is-entering')
    bottomBar.addEventListener('animationend', () => bottomBar.classList.remove('is-entering'), { once: true })
  })
}

