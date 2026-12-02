import { Application, Container } from 'pixi.js'
import { createApiClient } from '@wedding/api'
import {
  BACKGROUND_SOURCE_WIDTH,
  CHARACTER_SIZE_RATIO,
  GUESTS_PER_REPEAT,
  MIN_BACKGROUND_REPEATS,
  SYNC_INTERVAL_MS,
  WALK_AREA,
} from './config'
import { createBackground } from './scene/background'
import { GuestLayer } from './scene/guests'
import type { WalkArea } from './scene/guest'
import { enableVerticalScroll } from './scene/scroll'
import { createCharacterDialog } from './ui/createCharacter'

const api = createApiClient(import.meta.env.VITE_API_BASE_URL ?? '')

/** 실제 방명록: 정원, 캐릭터, 만들기 창 */
export async function startApp() {
  const root = document.querySelector<HTMLDivElement>('#app')!

  const app = new Application()
  await app.init({
    resizeTo: root,
    background: '#141210',
    resolution: window.devicePixelRatio,
    autoDensity: true,
  })
  root.appendChild(app.canvas)

  // world: 스크롤로 함께 움직이는 것들 (배경, 캐릭터). UI 는 world 밖(HTML)에 둔다
  const world = new Container()
  app.stage.addChild(world)

  const background = await createBackground()
  const guests = new GuestLayer()
  world.addChild(background.container, guests.view)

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
  const fab = document.createElement('button')
  fab.className = 'fab'
  fab.textContent = '캐릭터 만들기'
  fab.addEventListener('click', () => dialog.open())
  root.append(fab)
}

