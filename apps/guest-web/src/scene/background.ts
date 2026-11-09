import { Assets, Container, Sprite, type Texture } from 'pixi.js'
import topUrl from '../assets/backgrounds/bg_top.webp'
import repeatUrl from '../assets/backgrounds/bg_repeat.webp'
import { BACKGROUND_SOURCE_WIDTH } from '../config'

export interface Background {
  container: Container
  /** 화면 기준 배경 전체 높이 */
  height: number
  /** 배경 원본 좌표 기준 전체 높이 (캐릭터 이동 범위 계산용) */
  sourceHeight: number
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
