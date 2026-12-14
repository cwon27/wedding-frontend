import { Application, Container } from 'pixi.js'
import { createApiClient } from '@wedding/api'
import { enableAutoReload } from './autoReload'
import {
  BACKGROUND_SOURCE_WIDTH,
  bubbleZoom,
  CHARACTER_SIZE_RATIO,
  characterBodySize,
  COUPLE_FIRST_TALK_MS,
  COUPLE_SPOTS,
  DRAG_EDGE_SCROLL,
  DRAG_THRESHOLD,
  SYNC_INTERVAL_MS,
  TOP_BUTTON_AFTER_SCREENS,
  WALK_AREA,
} from './config'
import { createBackground } from './scene/background'
import { loadBubbleArt, maxBubbleHeight } from './scene/bubble'
import { CoupleLayer } from './scene/couple'
import { GuestLayer } from './scene/guests'
import { type GuestSprite, nameFontSize, type WalkArea } from './scene/guest'
import { enableVerticalScroll } from './scene/scroll'
import { createCharacterDialog } from './ui/createCharacter'
import { h, watchOverlays } from './ui/dom'
import { icon } from './ui/icons'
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
  // 목록에서 하객을 누르면 정원의 그 하객에게 간다 (focusGuest 는 아래에서 정원을 만든 뒤 정의)
  const guestList = createGuestList(api, (id) => focusGuest(id))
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
    top: limits().top,
    bottom: background.sourceHeight - WALK_AREA.bottomMargin,
    talkTop: limits().talkTop,
  })

  /**
   * 단상 위 신랑·신부를 가리지 않게 하는 두 높이 (배경 원본 좌표, 발 위치).
   * - top: 하객 발이 올라갈 수 있는 가장 위 = 신랑·신부 이름표 아래 + 하객 키 + 여백 (머리가 이름표 아래)
   * - talkTop: 발이 이보다 위면 말하지 않는다 = 거기에 가장 긴 메시지(50자)의 말풍선 높이를 더한 곳
   * 처음엔 말풍선 높이까지 걷는 영역에서 빼서(폰 약 1140) 맨 위 단상 그림 안에 하객이 4명 남짓만 섰다. 몸과 말풍선을 따로 막아 위쪽 띠를 넓혔다.
   * 하객 키·글자 크기가 폰/PC 마다 달라서 화면 폭이 바뀔 때만 다시 잰다 (말풍선 높이를 재려면 글자를 그려 봐야 해서 매 프레임 하지 않는다)
   */
  let limitsFor = { width: 0, top: WALK_AREA.top, talkTop: WALK_AREA.top }
  const limits = () => {
    if (limitsFor.width !== app.screen.width) {
      const s = scale()
      const size = app.screen.width * CHARACTER_SIZE_RATIO
      const nameTagBottom = COUPLE_SPOTS.groom.y * s + 2 + nameFontSize(size) * 1.5 // 이름표는 발 2px 아래, 글자 + 테두리
      const bodyFeet = nameTagBottom + characterBodySize(size) + 4
      const talkFeet = bodyFeet + maxBubbleHeight(size, bubbleZoom(size)) + 4 // 말풍선은 머리 4px 위
      limitsFor = {
        width: app.screen.width,
        top: Math.max(WALK_AREA.top, Math.ceil(bodyFeet / s)),
        talkTop: Math.max(WALK_AREA.top, Math.ceil(talkFeet / s)),
      }
    }
    return limitsFor
  }

  // 하객 수에 맞춰 반복 타일 수를 늘린다 (그림을 받기 전의 하객도 센다 — 처음부터 넓게 흩어지게)
  const repeats = () => background.repeatsFor(guests.count)
  let laidOutRepeats = 0
  const scroll = enableVerticalScroll(app, world, () => background.height, () => drag !== null)
  const relayout = () => {
    laidOutRepeats = repeats()
    background.layout(app.screen.width, laidOutRepeats)
    scroll.refresh()
  }
  relayout()
  app.renderer.on('resize', relayout)

  /**
   * 하객 끌기. 하객을 누르면 잡고(drag), DRAG_THRESHOLD 넘게 움직이면 끌기 시작 — 그보다 적게 움직이고 떼면 탭(말풍선).
   * 잡은 손가락으로는 정원을 스크롤하지 않는다. 자리는 매 프레임 손가락 위치로 맞춘다(가장자리에서 정원이 스크롤돼도 손가락 아래에 있게).
   * offset: 누른 곳과 발의 차이 — 머리를 잡았으면 머리가 손가락 아래에 그대로 있게
   */
  let drag: {
    sprite: GuestSprite
    start: { x: number; y: number }
    last: { x: number; y: number }
    offset: { x: number; y: number }
    active: boolean
  } | null = null
  guests.onPress = (sprite, global) => {
    const feet = sprite.view.getGlobalPosition()
    drag = { sprite, start: global, last: global, offset: { x: feet.x - global.x, y: feet.y - global.y }, active: false }
  }
  const toCanvas = (e: PointerEvent) => {
    const rect = app.canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  window.addEventListener('pointermove', (e) => {
    if (!drag) return
    drag.last = toCanvas(e)
    if (!drag.active && Math.hypot(drag.last.x - drag.start.x, drag.last.y - drag.start.y) > DRAG_THRESHOLD) {
      drag.active = true
      drag.sprite.startDrag()
    }
  })
  /** 잡은 하객의 발을 손가락 위치(+ offset)로. 정원이 스크롤돼도 맞게 world.y 를 뺀다 */
  const followFinger = () => {
    if (!drag) return
    const s = scale()
    drag.sprite.dragTo((drag.last.x + drag.offset.x) / s, (drag.last.y + drag.offset.y - world.y) / s, guests.areaOf(drag.sprite.id, walkArea()))
  }
  const endDrag = (e: PointerEvent) => {
    if (drag?.active && !drag.sprite.view.destroyed) {
      // 빠르게 끌고 놓으면 다음 프레임 전에 손을 떼서 마지막 위치가 안 들어갔다 → 놓는 순간 한 번 더 맞춘다
      drag.last = toCanvas(e)
      followFinger()
      drag.sprite.endDrag()
    }
    drag = null
  }
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)

  const dragTick = (dtMs: number) => {
    if (!drag?.active) return
    if (drag.sprite.view.destroyed) {
      drag = null // 끄는 사이 삭제됨
      return
    }
    const { zone, speed } = DRAG_EDGE_SCROLL
    if (drag.last.y < zone) scroll.by((-speed * dtMs) / 1000)
    else if (drag.last.y > app.screen.height - zone) scroll.by((speed * dtMs) / 1000)
    followFinger()
  }

  /** 방명록 목록에서 하객을 눌렀을 때: 그 하객을 화면 가운데로 스크롤하고, 하객은 잠시 멈춰 말풍선 */
  const focusGuest = (id: string) => {
    guestList.close()
    const spot = guests.focus(id)
    if (spot) scroll.centerOn(spot.y * scale() - characterBodySize(app.screen.width * CHARACTER_SIZE_RATIO) / 2) // 발이 아니라 몸 가운데를
    else showToast('정원에서 이 하객을 찾지 못했어요')
  }

  app.ticker.add((ticker) => {
    dragTick(ticker.deltaMS)
    couple.tick(ticker.deltaMS, scale(), app.screen.width * CHARACTER_SIZE_RATIO)
    // 지금 보이는 세로 범위 (배경 원본 좌표). world 를 위로 올려 스크롤하므로 -world.y 가 화면 맨 위
    const view = { top: -world.y / scale(), bottom: (-world.y + app.screen.height) / scale() }
    guests.tick(ticker.deltaMS, walkArea(), scale(), app.screen.width * CHARACTER_SIZE_RATIO, view, app.screen.height)
  })

  // 새 하객 확인: 처음엔 전체, 이후엔 바뀐 캐릭터만.
  // 목록만 받으면 끝난다 — 걷기 시트는 GuestLayer 가 보이는 화면 가까운 하객부터 뒤에서 받아 받는 대로 정원에 세운다.
  // 예전에는 그림을 다 받을 때까지 기다려서, 하객 200명(약 31MB)이면 입장 버튼이 15초 넘게 안 나왔다.
  // 정원 길이는 하객 수로 먼저 늘리고 새 하객 자리는 그 뒤에 정한다 — 늘리기 전의 짧은 정원에 세우면 위쪽에 몰렸다
  let cursor: string | null = null
  const sync = async () => {
    try {
      const res = await api.getCharacters(cursor)
      cursor = res.syncCursor ?? cursor
      guests.apply(res.characters, walkArea) // 보일 하객 수(count)가 바로 바뀐다
      if (repeats() !== laidOutRepeats) relayout()
      guests.placeNewGuests()
    } catch (e) {
      console.warn('하객 목록을 불러오지 못했어요', e)
    }
  }
  await sync() // 목록만 기다린다
  window.setInterval(sync, SYNC_INTERVAL_MS)

  // 내 캐릭터 상태가 바뀌면 (후보를 고름 → 정원에 "입장 대기 중", 완성 → 걷기 시작) 바로 반영한다
  const dialog = createCharacterDialog(api, async (me) => {
    await sync()
    if (me.status === 'complete') guests.say(me.id) // 그림을 아직 받는 중이면 그려지는 순간에 뜬다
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

  // 맨 위로: 화면 절반 넘게 내려가면 하단 버튼 위 오른쪽에 스르륵 나타난다. 하단 버튼 묶음 안에 둬서 입장·창 열림 때 같이 숨는다
  const topButton = h('button', { type: 'button', class: 'top-button', 'aria-label': '맨 위로' }, icon('arrowUp'))
  topButton.addEventListener('click', () => scroll.toTop())
  app.ticker.add(() => topButton.classList.toggle('is-visible', -world.y > app.screen.height * TOP_BUTTON_AFTER_SCREENS))

  root.append(
    h('div', { class: 'menu' }, menuButton, menuItems),
    h('div', { class: 'bottom-bar' }, createButton, infoButton, topButton),
  )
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

