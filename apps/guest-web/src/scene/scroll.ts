import type { Application, Container } from 'pixi.js'

/**
 * 손가락 드래그 / 마우스 휠로 world 를 위아래로 움직인다.
 * @param isHoldingGuest 하객을 잡고 있으면 true — 그 손가락으로는 스크롤하지 않는다 (하객 끌기).
 *   PixiJS 가 캔버스의 pointerdown 을 이 함수보다 먼저 받아(앱을 만들 때 먼저 등록) 하객을 눌렀는지 이미 알고 있다
 */
export function enableVerticalScroll(
  app: Application,
  world: Container,
  getContentHeight: () => number,
  isHoldingGuest: () => boolean = () => false,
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

  /** 부드럽게 옮기는 중인 애니메이션. 하객이 끌거나 휠을 굴리면 바로 멈추고 손을 따른다 */
  let animation: number | null = null
  const stopAnimation = () => {
    if (animation !== null) cancelAnimationFrame(animation)
    animation = null
  }
  /** y 까지 처음 빠르고 끝에서 천천히 (거리에 따라 0.4~0.9초). 움직임 줄이기 설정이면 바로 */
  const animateTo = (y: number) => {
    stopAnimation()
    const from = world.y
    const to = clamp(y)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      world.y = to
      return
    }
    const duration = Math.min(900, Math.max(400, Math.abs(to - from) / 6))
    const start = performance.now()
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      world.y = from + (to - from) * (1 - (1 - p) ** 3)
      animation = p < 1 ? requestAnimationFrame(step) : null
    }
    animation = requestAnimationFrame(step)
  }

  canvas.addEventListener('pointerdown', (e) => {
    stopAnimation()
    if (isHoldingGuest()) return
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
      stopAnimation()
      scrollTo(world.y - e.deltaY)
    },
    { passive: false },
  )

  return {
    /** 화면 크기나 배경 높이가 바뀐 뒤 범위를 다시 맞춘다 */
    refresh: () => scrollTo(world.y),
    /** 맨 위로 부드럽게 ("맨 위로" 버튼) */
    toTop: () => animateTo(0),
    /** 화면 px 만큼 바로 스크롤 (하객을 끌다가 화면 가장자리에 닿았을 때). 양수면 아래쪽 정원이 보인다 */
    by: (dy: number) => {
      stopAnimation()
      scrollTo(world.y - dy)
    },
    /** world 안의 y(화면 px)가 화면 가운데에 오게 부드럽게 (방명록 목록에서 하객 찾아가기) */
    centerOn: (y: number) => animateTo(app.screen.height / 2 - y),
  }
}
