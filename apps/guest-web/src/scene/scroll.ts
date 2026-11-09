import type { Application, Container } from 'pixi.js'

/**
 * 손가락 드래그 / 마우스 휠로 world 를 위아래로 움직인다.
 * 나중에 캐릭터 드래그를 넣을 때는 캐릭터를 잡은 경우 이 스크롤이 동작하지 않게 막아야 한다.
 */
export function enableVerticalScroll(
  app: Application,
  world: Container,
  getContentHeight: () => number,
) {
  const canvas = app.canvas
  let dragStartY: number | null = null
  let worldStartY = 0

  const clamp = (y: number) => {
    const minY = Math.min(0, app.screen.height - getContentHeight())
    return Math.max(minY, Math.min(0, y))
  }
  const scrollTo = (y: number) => {
    world.y = clamp(y)
  }

  canvas.addEventListener('pointerdown', (e) => {
    dragStartY = e.clientY
    worldStartY = world.y
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (dragStartY !== null) scrollTo(worldStartY + e.clientY - dragStartY)
  })
  const endDrag = () => {
    dragStartY = null
  }
  canvas.addEventListener('pointerup', endDrag)
  canvas.addEventListener('pointercancel', endDrag)
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      scrollTo(world.y - e.deltaY)
    },
    { passive: false },
  )

  return {
    /** 화면 크기나 배경 높이가 바뀐 뒤 범위를 다시 맞춘다 */
    refresh: () => scrollTo(world.y),
  }
}
