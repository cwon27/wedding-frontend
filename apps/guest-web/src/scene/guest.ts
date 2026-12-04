import { AnimatedSprite, Container, Rectangle, Text, Texture } from 'pixi.js'
import type { Character } from '@wedding/api'
import { bubbleZoom, characterBodySize, DROP, FONT, isWideStage, WAITING_SPOT, WALK_FRAME_MS, WALK_PAUSE_MS, WALK_SPEED, WALK_STILL_FRAMES } from '../config'
import { SpeechBubble } from './bubble'


export interface WalkArea {
  left: number
  right: number
  top: number
  bottom: number
}

const rand = (min: number, max: number) => min + Math.random() * (max - min)

/** 걷기 시트가 준비되기 전, 고른 캐릭터가 서 있는 말풍선 */
const WAITING_TEXT = '입장 대기 중...'


/**
 * 이름표: 보통 굵기, 흰 글씨. 크기는 폰 13px, PC(넓은 무대) 16px — nameFontSize().
 * 캐릭터 크기에 따라 키우지 않는다 (PC 에서 너무 커 보였다). 밝은 바닥에서도 읽히게 검은 테두리를 두른다.
 */
export const nameFontSize = (characterSize: number) => (isWideStage(characterSize) ? 16 : 13)

export const NAME_STYLE = {
  fontFamily: FONT,
  fontSize: 13,
  fill: '#ffffff',
  // 밝은 단상·꽃 위에서도 읽히게 반투명 검은 테두리 + 아래 그림자 (4px 불투명은 너무 또렷했다)
  stroke: { color: '#000000', width: 3, alpha: 0.6, join: 'round' as const },
  dropShadow: { color: '#000000', alpha: 0.6, blur: 1, distance: 1, angle: Math.PI / 2 },
}

/**
 * 하객 캐릭터 1명: 걷기 애니메이션 + 이름표 + 말풍선.
 * 위치는 배경 원본 좌표로 들고 있다가 그릴 때 화면 배율을 곱한다 (화면 크기가 바뀌어도 자리 유지).
 *
 * 대기 모드(waiting): 후보를 골랐지만 걷기 시트가 아직일 때. 고른 정지 그림 한 장으로 꽃길 가운데(WAITING_SPOT)에 서서
 * "입장 대기 중..." 말풍선을 계속 띄운다. 걷기 시트가 준비되면 GuestLayer 가 같은 자리에 걷는 캐릭터로 바꾼다.
 */
export class GuestSprite {
  readonly view = new Container()
  private readonly body: AnimatedSprite
  private readonly nameTag: Text
  private readonly bubble = new SpeechBubble()
  /** 말풍선을 띄워야 하는데 아직 캐릭터 크기를 모를 때 (첫 tick 전) */
  private bubblePending = false
  /** 걷기 동작 프레임 (시트를 왼쪽 위부터 읽은 순서). 모두 오른쪽을 보고 있다 */
  private readonly frames: Texture[]

  private x: number
  private y: number
  private target: { x: number; y: number } | null = null
  private idleMs = rand(0, 2000)
  /** 걷는 도중 정지 칸에서 서 있는 남은 시간. 0 보다 크면 이동하지 않는다 */
  private stepPauseMs = 0
  private talkInMs = rand(4000, 20000)
  private bubbleMs = 0
  private data: Character
  /** 걷기 시트 대신 정지 그림으로 서서 기다리는 중 */
  readonly waiting: boolean
  /** 떨어지는 연출이 시작된 뒤 지난 시간. null 이면 연출 없음(또는 끝남) */
  private dropMs: number | null = null

  /**
   * @param image 걷기 시트, 대기 모드면 고른 정지 그림
   * @param at    처음 서 있을 자리. 없으면 대기 모드는 꽃길 가운데(WAITING_SPOT), 그 외는 정원 아무 곳
   * @param drop  위에서 떨어지며 나타날지 (정원을 연 뒤 새로 입장 대기하는 캐릭터)
   */
  constructor(data: Character, image: Texture, area: WalkArea, at?: { x: number; y: number }, drop = false) {
    this.data = data
    this.waiting = data.status !== 'complete'
    // 걷기 시트는 한 방향(오른쪽 보기)의 걷기 동작 12칸이다. 행이 방향이 아니라, 왼쪽 위부터 차례로 한 번 걷는 동작
    // (예전에는 행마다 앞/옆/뒤 방향이었다 — 앞·뒷모습을 AI 가 지어내면 칸마다 다른 사람처럼 보여서 바꿨다)
    this.frames = this.waiting ? sliceSheet(image, 1, 1) : sliceSheet(image, data.sprite!.columns, data.sprite!.rows)
    const spot = WAITING_SPOT
    this.x = at?.x ?? (this.waiting ? spot.x + rand(-spot.spreadX, spot.spreadX) : rand(area.left, area.right))
    this.y = at?.y ?? (this.waiting ? spot.y + rand(-spot.spreadY, spot.spreadY) : rand(area.top, area.bottom))

    this.body = new AnimatedSprite(this.frames)
    this.body.anchor.set(0.5, 1) // 발 위치가 기준점
    // animationSpeed 는 "60fps 기준 한 틱에 몇 프레임" — 한 칸을 WALK_FRAME_MS 동안 보여 준다
    this.body.animationSpeed = 1000 / WALK_FRAME_MS / 60
    // 걷기 한 바퀴가 끝나 정지 칸(0번)으로 돌아오면: 그 그림으로 멈춰 서서 1~2초 쉬었다가 다시 걷는다
    this.body.onLoop = () => {
      if (!this.target) return
      this.body.gotoAndStop(0)
      this.stepPauseMs = rand(WALK_PAUSE_MS.min, WALK_PAUSE_MS.max)
    }

    this.nameTag = new Text({
      text: data.name ?? '',
      style: NAME_STYLE,
    })
    this.nameTag.anchor.set(0.5, 0)

    this.bubblePending = this.waiting // 대기 모드는 "입장 대기 중..." 을 계속 띄운다
    // 움직임 줄이기 설정을 켠 사람에게는 연출 없이 바로 보인다
    if (drop && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.dropMs = 0
      this.nameTag.visible = false // 이름표와 말풍선은 땅에 닿은 뒤에
    }
    this.view.addChild(this.body, this.nameTag, this.bubble.view)
    this.view.eventMode = 'static'
    this.view.cursor = 'pointer'
    this.view.on('pointertap', () => this.say())
  }

  get id() {
    return this.data.id
  }

  /** 지금 서 있는 자리 (배경 원본 좌표). 대기 모드 캐릭터를 같은 자리에서 걷는 캐릭터로 바꿀 때 쓴다 */
  get position() {
    return { x: this.x, y: this.y }
  }

  update(data: Character) {
    this.data = data
    this.nameTag.text = data.name ?? ''
  }

  /** 말풍선 띄우기 (탭하거나 가끔 저절로) */
  say(ms = 4000) {
    this.bubbleMs = ms
    this.bubblePending = true
  }

  /** 매 프레임 호출. scale = 화면 px / 배경 원본 px, size = 캐릭터 화면 크기 */
  tick(dtMs: number, area: WalkArea, scale: number, size: number) {
    if (size !== this.size) this.resize(size)
    if (this.dropMs !== null) {
      this.dropTick(dtMs, scale)
      return
    }
    if (!this.waiting) {
      this.walk(dtMs, area)
      this.talk(dtMs)
    }

    if (this.bubblePending) {
      this.bubblePending = false
      this.bubble.show(this.message(), size, bubbleZoom(size))
    }
    this.bubble.tick(dtMs)

    this.view.x = Math.round(this.x * scale)
    this.view.y = Math.round(this.y * scale)
    this.view.zIndex = this.view.y // 아래쪽 캐릭터가 위쪽 캐릭터를 가린다
  }

  /**
   * 떨어지는 연출: 처음 fallMs 동안 위(DROP.height)에서 제자리로 점점 빨라지며(t²) 떨어지고,
   * 닿으면 landMs 동안 납작했다가(세로 squash, 가로는 반대로 조금 넓게) 돌아온다. 끝나면 이름표·말풍선.
   * view 의 기준점이 발이라 세로로 줄여도 발은 바닥에 붙어 있다.
   */
  private dropTick(dtMs: number, scale: number) {
    this.dropMs! += dtMs
    const t = this.dropMs!
    let offset = 0
    let squash = 1
    if (t < DROP.fallMs) {
      const p = t / DROP.fallMs
      offset = DROP.height * (1 - p * p)
    } else if (t < DROP.fallMs + DROP.landMs) {
      const p = (t - DROP.fallMs) / DROP.landMs
      squash = DROP.squash + (1 - DROP.squash) * p // 납작 → 원래대로
    } else {
      this.dropMs = null
      this.nameTag.visible = true
      this.bubblePending = this.waiting
    }
    this.view.scale.set(2 - squash, squash)
    this.view.x = Math.round(this.x * scale)
    this.view.y = Math.round((this.y - offset) * scale)
    this.view.zIndex = Math.round(this.y * scale) // 떨어지는 동안에도 앞뒤 순서는 서 있을 자리 기준
  }

  destroy() {
    this.view.destroy({ children: true })
  }

  private size = 0
  /** 화면 크기가 바뀌었을 때만 크기 관련 값을 다시 계산한다 (글자 다시 그리기 비용 절약) */
  private resize(size: number) {
    this.size = size
    const bodySize = characterBodySize(size) // 폰은 신랑·신부와 같은 1.25배
    const frameScale = bodySize / this.frames[0].height
    this.body.scale.set(this.body.scale.x < 0 ? -frameScale : frameScale, frameScale)
    this.nameTag.style.fontSize = nameFontSize(size)
    this.nameTag.y = 2
    this.bubble.view.y = -bodySize - 4
    if (this.bubble.visible) this.bubblePending = true // 크기가 바뀌면 새 크기로 다시 (글자도 처음부터)
  }

  private message() {
    return this.waiting ? WAITING_TEXT : (this.data.dialogue ?? '')
  }

  private walk(dtMs: number, area: WalkArea) {
    if (!this.target) {
      this.idleMs -= dtMs
      if (this.idleMs > 0) return
      this.target = { x: rand(area.left, area.right), y: rand(area.top, area.bottom) }
    }

    if (this.stepPauseMs > 0) {
      this.stepPauseMs -= dtMs
      if (this.stepPauseMs > 0) return // 정지 그림으로 서 있는 중: 이동하지 않는다
      this.body.gotoAndPlay(WALK_STILL_FRAMES) // 정지 칸은 건너뛰고 바로 걷는 칸부터
    }

    const dx = this.target.x - this.x
    const dy = this.target.y - this.y
    const dist = Math.hypot(dx, dy)
    const step = (WALK_SPEED * dtMs) / 1000
    if (dist <= step) {
      this.x = this.target.x
      this.y = this.target.y
      this.target = null
      this.idleMs = rand(1500, 5000)
      this.stepPauseMs = 0
      this.body.gotoAndStop(0)
      return
    }
    this.x += (dx / dist) * step
    this.y += (dy / dist) * step

    // 시트는 오른쪽을 보고 걷는다 → 왼쪽으로 갈 때만 좌우 반전. 거의 위아래로만 갈 때는 보던 방향을 그대로 둔다
    if (Math.abs(dx) > 0.5) {
      this.body.scale.x = dx < 0 ? -Math.abs(this.body.scale.x) : Math.abs(this.body.scale.x)
    }
    if (!this.body.playing) this.body.gotoAndPlay(WALK_STILL_FRAMES) // 서 있다가 걷기 시작: 정지 칸 말고 걷는 칸부터
  }

  private talk(dtMs: number) {
    if (this.bubbleMs > 0) {
      this.bubbleMs -= dtMs
      if (this.bubbleMs <= 0) this.bubble.hide()
      return
    }
    this.talkInMs -= dtMs
    if (this.talkInMs <= 0) {
      this.talkInMs = rand(10000, 30000)
      this.say()
    }
  }
}

/**
 * 이 크기(px) 미만의 칸은 작은 진짜 도트(가짜 생성기의 64px)라 크게 키워 그린다.
 * 이상이면 AI 그림을 화면 밀도에 맞게 줄여 둔 것(192px)이라 거의 1:1 로 그린다.
 */
const PIXEL_ART_MAX_FRAME = 128

/** columns x rows 스프라이트시트를 왼쪽 위부터 읽는 순서의 프레임 목록으로 자른다 */
function sliceSheet(sheet: Texture, columns: number, rows: number): Texture[] {
  const w = sheet.width / columns
  const h = sheet.height / rows
  // 작은 도트를 키울 때는 최근접(흐려지지 않게), 큰 그림을 줄일 때는 부드럽게(선이 끊기지 않게)
  sheet.source.scaleMode = h < PIXEL_ART_MAX_FRAME ? 'nearest' : 'linear'
  return Array.from({ length: rows * columns }, (_, i) => {
    const c = i % columns
    const r = Math.floor(i / columns)
    return new Texture({ source: sheet.source, frame: new Rectangle(c * w, r * h, w, h) })
  })
}
