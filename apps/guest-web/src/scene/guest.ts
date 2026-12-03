import { AnimatedSprite, Container, Graphics, Rectangle, Text, Texture } from 'pixi.js'
import type { Character } from '@wedding/api'
import { WALK_SPEED } from '../config'

/** 스프라이트시트 행 = 방향 */
const ROW = { front: 0, side: 1, back: 2 } as const

export interface WalkArea {
  left: number
  right: number
  top: number
  bottom: number
}

const rand = (min: number, max: number) => min + Math.random() * (max - min)

/** 걷기 시트가 준비되기 전, 고른 캐릭터가 서 있는 말풍선 */
const WAITING_TEXT = '입장 대기 중...'

/** 화면 전체와 같은 픽셀 폰트 (index.html 에서 불러온다) */
export const FONT = ['NeoDunggeunmo Pro', 'sans-serif']

/**
 * 이름표: 입장 화면의 이름(.intro-hero figcaption)과 같은 모양 — 16px, 보통 굵기, 흰 글씨.
 * 캐릭터 크기에 따라 키우지 않는다 (PC 에서 너무 커 보였다). 밝은 바닥에서도 읽히게 검은 테두리를 두른다.
 */
export const NAME_STYLE = {
  fontFamily: FONT,
  fontSize: 16,
  fill: '#ffffff',
  // 밝은 단상·꽃 위에서도 읽히게 반투명 검은 테두리 + 아래 그림자 (4px 불투명은 너무 또렷했다)
  stroke: { color: '#000000', width: 3, alpha: 0.6, join: 'round' as const },
  dropShadow: { color: '#000000', alpha: 0.6, blur: 1, distance: 1, angle: Math.PI / 2 },
}

/**
 * 하객 캐릭터 1명: 걷기 애니메이션 + 이름표 + 말풍선.
 * 위치는 배경 원본 좌표로 들고 있다가 그릴 때 화면 배율을 곱한다 (화면 크기가 바뀌어도 자리 유지).
 *
 * 대기 모드(waiting): 후보를 골랐지만 걷기 시트가 아직일 때. 고른 정지 그림 한 장으로 단상 앞에 서서
 * "입장 대기 중..." 말풍선을 계속 띄운다. 걷기 시트가 준비되면 GuestLayer 가 같은 자리에 걷는 캐릭터로 바꾼다.
 */
export class GuestSprite {
  readonly view = new Container()
  private readonly body: AnimatedSprite
  private readonly nameTag: Text
  private readonly bubble = new Container()
  private readonly frames: Texture[][]

  private x: number
  private y: number
  private target: { x: number; y: number } | null = null
  private idleMs = rand(0, 2000)
  private talkInMs = rand(4000, 20000)
  private bubbleMs = 0
  private data: Character
  /** 걷기 시트 대신 정지 그림으로 서서 기다리는 중 */
  readonly waiting: boolean

  /**
   * @param image 걷기 시트, 대기 모드면 고른 정지 그림
   * @param at    처음 서 있을 자리. 없으면 대기 모드는 단상 앞, 그 외는 정원 아무 곳
   */
  constructor(data: Character, image: Texture, area: WalkArea, at?: { x: number; y: number }) {
    this.data = data
    this.waiting = data.status !== 'complete'
    if (this.waiting) {
      const still = sliceSheet(image, 1, 1)[0]
      this.frames = [still, still, still] // 앞/옆/뒤 모두 같은 그림
    } else {
      this.frames = sliceSheet(image, data.sprite!.columns, data.sprite!.rows)
    }
    const center = (area.left + area.right) / 2
    this.x = at?.x ?? (this.waiting ? center + rand(-80, 80) : rand(area.left, area.right))
    this.y = at?.y ?? (this.waiting ? area.top + rand(0, 60) : rand(area.top, area.bottom))

    this.body = new AnimatedSprite(this.frames[ROW.front])
    this.body.anchor.set(0.5, 1) // 발 위치가 기준점
    this.body.animationSpeed = 0.12

    this.nameTag = new Text({
      text: data.name ?? '',
      style: NAME_STYLE,
    })
    this.nameTag.anchor.set(0.5, 0)

    this.bubble.visible = this.waiting
    this.view.addChild(this.body, this.nameTag, this.bubble)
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
    this.bubble.visible = true
  }

  /** 매 프레임 호출. scale = 화면 px / 배경 원본 px, size = 캐릭터 화면 크기 */
  tick(dtMs: number, area: WalkArea, scale: number, size: number) {
    if (!this.waiting) {
      this.walk(dtMs, area)
      this.talk(dtMs)
    }

    if (size !== this.size) this.resize(size)
    this.layoutBubble(size)

    this.view.x = Math.round(this.x * scale)
    this.view.y = Math.round(this.y * scale)
    this.view.zIndex = this.view.y // 아래쪽 캐릭터가 위쪽 캐릭터를 가린다
  }

  destroy() {
    this.view.destroy({ children: true })
  }

  private size = 0
  /** 화면 크기가 바뀌었을 때만 크기 관련 값을 다시 계산한다 (글자 다시 그리기 비용 절약) */
  private resize(size: number) {
    this.size = size
    const frameScale = size / this.frames[0][0].height
    this.body.scale.set(this.body.scale.x < 0 ? -frameScale : frameScale, frameScale)
    this.nameTag.y = 2
    this.bubble.y = -size - 4
  }

  private walk(dtMs: number, area: WalkArea) {
    if (!this.target) {
      this.idleMs -= dtMs
      if (this.idleMs > 0) return
      this.target = { x: rand(area.left, area.right), y: rand(area.top, area.bottom) }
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
      this.body.gotoAndStop(0)
      return
    }
    this.x += (dx / dist) * step
    this.y += (dy / dist) * step

    // 많이 움직이는 축으로 방향을 정한다. 옆모습은 오른쪽을 보고 있다고 가정하고 왼쪽이면 뒤집는다
    const row = Math.abs(dx) > Math.abs(dy) ? ROW.side : dy > 0 ? ROW.front : ROW.back
    if (this.body.textures !== this.frames[row]) {
      this.body.textures = this.frames[row]
    }
    this.body.scale.x = row === ROW.side && dx < 0 ? -Math.abs(this.body.scale.x) : Math.abs(this.body.scale.x)
    if (!this.body.playing) this.body.play()
  }

  private talk(dtMs: number) {
    if (this.bubbleMs > 0) {
      this.bubbleMs -= dtMs
      if (this.bubbleMs <= 0) this.bubble.visible = false
      return
    }
    this.talkInMs -= dtMs
    if (this.talkInMs <= 0) {
      this.talkInMs = rand(10000, 30000)
      this.say()
    }
  }

  private bubbleSize = 0
  private layoutBubble(size: number) {
    if (!this.bubble.visible || this.bubbleSize === size) return
    this.bubbleSize = size
    drawBubble(this.bubble, this.waiting ? WAITING_TEXT : (this.data.dialogue ?? ''), size)
  }
}

/**
 * 말풍선 그리기: target 을 비우고 흰 둥근 상자 + 말꼬리 + 글자를 넣는다. 말꼬리 끝이 (0, 6).
 * 하객과 단상 위 신랑·신부(couple.ts)가 같이 쓴다. size = 캐릭터 화면 크기 (글자 크기와 줄바꿈 폭의 기준)
 */
export function drawBubble(target: Container, message: string, size: number) {
  target.removeChildren().forEach((c) => c.destroy())

  const fontSize = Math.max(10, Math.round(size * 0.2))
  const text = new Text({
    text: message,
    style: { fontFamily: FONT, fontSize, fill: '#222222', wordWrap: true, wordWrapWidth: size * 2.4, breakWords: true },
  })
  const pad = fontSize * 0.6
  const w = text.width + pad * 2
  const h = text.height + pad * 2
  const box = new Graphics()
    .roundRect(-w / 2, -h, w, h, 4)
    .fill('#ffffff')
    .stroke({ width: 2, color: '#222222' })
    .poly([-5, 0, 5, 0, 0, 6]) // 말꼬리
    .fill('#ffffff')
  text.x = -w / 2 + pad
  text.y = -h + pad
  target.addChild(box, text)
}

/**
 * 이 크기(px) 미만의 칸은 작은 진짜 도트(가짜 생성기의 64px)라 크게 키워 그린다.
 * 이상이면 AI 그림을 화면 밀도에 맞게 줄여 둔 것(192px)이라 거의 1:1 로 그린다.
 */
const PIXEL_ART_MAX_FRAME = 128

/** columns x rows 스프라이트시트를 [행][열] 프레임으로 자른다 */
function sliceSheet(sheet: Texture, columns: number, rows: number): Texture[][] {
  const w = sheet.width / columns
  const h = sheet.height / rows
  // 작은 도트를 키울 때는 최근접(흐려지지 않게), 큰 그림을 줄일 때는 부드럽게(선이 끊기지 않게)
  sheet.source.scaleMode = h < PIXEL_ART_MAX_FRAME ? 'nearest' : 'linear'
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: columns }, (_, c) => new Texture({ source: sheet.source, frame: new Rectangle(c * w, r * h, w, h) })),
  )
}
