import './style.css'
import { Application, Container } from 'pixi.js'
import { GUESTS_PER_REPEAT, MIN_BACKGROUND_REPEATS } from './config'
import { createBackground } from './scene/background'
import { enableVerticalScroll } from './scene/scroll'

async function main() {
  const root = document.querySelector<HTMLDivElement>('#app')!

  const app = new Application()
  await app.init({
    resizeTo: root,
    background: '#141210',
    resolution: window.devicePixelRatio,
    autoDensity: true,
  })
  root.appendChild(app.canvas)

  // world: 스크롤로 함께 움직이는 것들 (배경, 캐릭터). UI 는 world 밖에 둔다
  const world = new Container()
  app.stage.addChild(world)

  const background = await createBackground()
  world.addChild(background.container)

  // TODO: 백엔드 연결 후 실제 하객 수로 교체
  const guestCount = 0
  const repeats = () => Math.max(MIN_BACKGROUND_REPEATS, Math.ceil(guestCount / GUESTS_PER_REPEAT))

  const scroll = enableVerticalScroll(app, world, () => background.height)
  const relayout = () => {
    background.layout(app.screen.width, repeats())
    scroll.refresh()
  }
  relayout()
  app.renderer.on('resize', relayout)
}

main()
