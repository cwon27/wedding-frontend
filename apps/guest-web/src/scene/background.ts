import { Assets, Container, Sprite, type Texture } from 'pixi.js'
import topUrl from '../assets/backgrounds/bg_top.webp'
import repeatUrl from '../assets/backgrounds/bg_repeat.webp'
import { BACKGROUND_SOURCE_WIDTH, GUESTS_PER_SCREEN, MIN_BACKGROUND_REPEATS, SCREEN_SOURCE_HEIGHT, WALK_AREA } from '../config'

export interface Background {
  container: Container
  /** 화면 기준 배경 전체 높이 */
  height: number
  /** 배경 원본 좌표 기준 전체 높이 (캐릭터 이동 범위 계산용) */
  sourceHeight: number
  /** 하객 수에 맞는 반복 타일 수 */
  repeatsFor(guestCount: number): number
  /** 화면 폭이 바뀌거나 하객 수가 늘었을 때 다시 배치 */
  layout(screenWidth: number, repeats: number): void
}

/**
 * 상단 1장 + 반복 타일 n장을 세로로 이어 붙인 배경.
 * 식전 모드(한 장짜리 고정 배경)를 추가할 때는 같은 Background 를 반환하는 함수를 하나 더 만들면 된다.
 */
export async function createBackground(): Promise<Background> {
  const [top, repeat] = await Promise.all([
    Assets.load<Texture>(topUrl),
    Assets.load<Texture>(repeatUrl),
  ])
  const container = new Container()

  const background: Background = {
    container,
    height: 0,
    sourceHeight: 0,
    repeatsFor(guestCount) {
      // 걸을 수 있는 세로 길이가 하객 GUESTS_PER_SCREEN 명당 SCREEN_SOURCE_HEIGHT 가 되게
      const needed = (guestCount / GUESTS_PER_SCREEN) * SCREEN_SOURCE_HEIGHT
      const inTop = top.height - WALK_AREA.top - WALK_AREA.bottomMargin // 상단 그림 안에서 걸을 수 있는 길이
      return Math.max(MIN_BACKGROUND_REPEATS, Math.ceil((needed - inTop) / repeat.height))
    },
    layout(screenWidth, repeats) {
      const scale = screenWidth / BACKGROUND_SOURCE_WIDTH
      container.removeChildren().forEach((child) => child.destroy())

      let y = 0
      for (const texture of [top, ...Array<Texture>(repeats).fill(repeat)]) {
        const sprite = new Sprite(texture)
        sprite.scale.set(scale)
        sprite.y = Math.round(y)
        container.addChild(sprite)
        y += texture.height * scale
      }
      background.height = y
      background.sourceHeight = y / scale
    },
  }
  return background
}
