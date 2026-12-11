import { AnimatedSprite, Container, Rectangle, Text, Texture } from 'pixi.js'
import type { Character } from '@wedding/api'
import {
  APPEAR,
  BACKGROUND_SOURCE_WIDTH,
  bubbleZoom,
  DROP_PAUSE_MS,
  characterBodySize,
  FONT,
  isWideStage,
  WAITING_SPOT,
  WALK_FRAME_MS,
  WALK_PAUSE_MS,
  WALK_SPEED,
  WALK_STILL_FRAMES,
  WANDER,
} from '../config'
import { SpeechBubble } from './bubble'


export interface WalkArea {
  left: number
  right: number
  /** 발이 올라갈 수 있는 가장 위 (머리가 단상 위 신랑·신부 이름표 아래) */
  top: number
  bottom: number
  /** 발이 이보다 위면 말풍선이 신랑·신부에 닿아서 말하지 않는다 (top 과 이 사이의 띠) */
  talkTop: number
}

/** 다음 목적지 고르기: 지금 자리 근처 후보 중 GuestLayer 가 덜 붐비는 곳을 고른다 (없으면 무작위) */
export type TargetPicker = (from: { x: number; y: number }, area: WalkArea) => { x: number; y: number }

/** 나타나는 방식: drop = 위에서 스르륵 내려오며 (새로 온 하객), fade = 제자리에서 페이드인 (원래 있던 하객), none = 그대로 */
export type Appear = 'drop' | 'fade' | 'none'

const rand = (min: number, max: number) => min + Math.random() * (max - min)

/** 누르는 영역의 폭 (캐릭터 칸 폭에 대한 비율). 하객 몸은 칸 가운데 약 절반이다 */
const HIT_WIDTH = 0.5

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
  private bubbleMs = 0
  private data: Character
  /** 걷기 시트 대신 정지 그림으로 서서 기다리는 중 */
  readonly waiting: boolean
  /** 나타나는 연출이 시작된 뒤 지난 시간. null 이면 연출 없음(또는 끝남) */
  private appearMs: number | null = null
  /** 나타나는 동안 위에서 내려오는 거리(배경 원본 px)와 걸리는 시간. fade 는 거리 0 */
  private appearFrom = 0
  private appearDuration: number = APPEAR.dropMs
  /** 마지막으로 받은 talkTop (탭해서 말할 때 확인) */
  private talkTop = -Infinity
  /** 손가락으로 끌고 있는 중: 걷기 동작만 하고 자리는 손가락을 따른다 */
  private dragging = false
  /** 방금 끌기를 끝냈다: 손을 뗄 때 같이 오는 탭(말풍선)을 한 번 무시한다 */
  private justDropped = false

  /**
   * @param image 걷기 시트, 대기 모드면 고른 정지 그림
   * @param at    처음 서 있을 자리. 없으면 대기 모드는 꽃길 가운데(WAITING_SPOT), 그 외는 정원 아무 곳
   * @param appear 나타나는 방식 (Appear). 대기 → 걷기로 같은 자리에서 바뀔 때는 none
   */
  constructor(data: Character, image: Texture, area: WalkArea, at?: { x: number; y: number }, appear: Appear = 'none') {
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
      if (this.dragging) {
        this.body.gotoAndPlay(WALK_STILL_FRAMES) // 끄는 동안은 정지 칸 없이 계속 걷는 동작
        return
      }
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
    if (appear !== 'none' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.appearMs = 0
      this.appearFrom = appear === 'drop' ? APPEAR.height : 0
      this.appearDuration = appear === 'drop' ? APPEAR.dropMs : APPEAR.fadeMs
      this.view.alpha = 0
      this.bubblePending = false // 대기 모드 말풍선은 다 나타난 뒤에
    }
    this.view.addChild(this.body, this.nameTag, this.bubble.view)
    this.view.eventMode = 'static'
    this.view.cursor = 'pointer'
    this.view.on('pointertap', () => {
      if (this.justDropped) {
        this.justDropped = false
        return
      }
      this.say()
    })
  }

  get id() {
    return this.data.id
  }

  /** 지금 서 있는 자리 (배경 원본 좌표). 대기 모드 캐릭터를 같은 자리에서 걷는 캐릭터로 바꿀 때 쓴다 */
  get position() {
    return { x: this.x, y: this.y }
  }

  /** 끌 수 있는 하객인가: 걷는 캐릭터이고 나타나는 연출이 끝났다 (대기 중인 캐릭터는 꽃길 가운데 그대로) */
  get draggable() {
    return !this.waiting && this.appearMs === null
  }

  /** 끌기 시작: 가던 길을 멈추고 제자리에서 걷는 동작만 계속한다 */
  startDrag() {
    this.dragging = true
    this.target = null
    this.stepPauseMs = 0
    this.body.gotoAndPlay(WALK_STILL_FRAMES)
  }

  /** 끄는 중: 발을 (x, y) 로 (걷는 영역 안으로 잘라서). 움직인 방향을 본다 */
  dragTo(x: number, y: number, area: WalkArea) {
    const nx = Math.max(area.left, Math.min(area.right, x))
    const ny = Math.max(area.top, Math.min(area.bottom, y))
    const dx = nx - this.x
    if (Math.abs(dx) > 0.5) this.face(dx)
    this.x = nx
    this.y = ny
  }

  /** 끌기 끝: 그 자리에 잠시(DROP_PAUSE_MS) 서 있다가 거기서 다시 걷는다 */
  endDrag() {
    this.dragging = false
    this.justDropped = true
    window.setTimeout(() => (this.justDropped = false), 0) // 탭이 안 오는 경우(다른 곳에서 손을 뗌)에도 다음 탭은 받게
    this.hold(rand(DROP_PAUSE_MS.min, DROP_PAUSE_MS.max))
  }

  /** 그 자리에 ms 동안 정지 그림으로 서 있다가 다시 걷는다 (끌어다 놓았을 때, 방명록 목록에서 찾아왔을 때) */
  hold(ms: number) {
    this.target = null
    this.stepPauseMs = 0
    this.idleMs = ms
    this.body.gotoAndStop(0)
  }

  /** 서 있는 중이면 쉬는 시간을 줄여 곧 걷게 한다 (옆 하객과 겹쳐 서 있을 때 GuestLayer 가 부른다) */
  moveSoon() {
    if (!this.target && !this.dragging && this.idleMs > 600) this.idleMs = rand(200, 600)
  }

  /** 서 있는 중인가 (걷는 중도, 끌리는 중도 아니다) */
  get standing() {
    return !this.target && !this.dragging
  }

  update(data: Character) {
    this.data = data
    this.nameTag.text = data.name ?? ''
  }

  /** 말풍선 띄우기 (탭하거나, GuestLayer 가 차례를 줄 때) */
  say(ms = 4000) {
    if (!this.waiting && this.y < this.talkTop) return // 단상 가까이에서는 말풍선이 신랑·신부를 가린다
    this.bubbleMs = ms
    this.bubblePending = true
  }

  /** 말풍선이 떠 있거나 곧 뜬다 (대기 모드의 "입장 대기 중..." 은 세지 않는다) */
  get talking() {
    return !this.waiting && (this.bubbleMs > 0 || this.bubblePending)
  }

  /** 저절로 말할 차례를 받을 수 있는가: 걷는 캐릭터이고 떨어지는 연출이 끝났다 */
  get canTalk() {
    return !this.waiting && this.appearMs === null && this.y >= this.talkTop
  }

  /** 화면 안에 보이는가 (말풍선까지 보이게 위로 캐릭터 2개 높이 여유) */
  onScreen(screenHeight: number) {
    const y = this.view.getGlobalPosition().y // 발 위치
    return y > this.size * 2 && y < screenHeight
  }

  /** 매 프레임 호출. scale = 화면 px / 배경 원본 px, size = 캐릭터 화면 크기 */
  tick(dtMs: number, area: WalkArea, scale: number, size: number, pickTarget?: TargetPicker) {
    if (size !== this.size) this.resize(size)
    this.talkTop = area.talkTop
    if (this.appearMs !== null) {
      this.appearTick(dtMs, scale)
      return
    }
    if (!this.waiting) {
      if (!this.dragging) this.walk(dtMs, area, pickTarget)
      this.talk(dtMs)
    }

    if (this.bubblePending) {
      this.bubblePending = false
      this.bubble.show(this.message(), size, bubbleZoom(size))
    }

    this.view.x = Math.round(this.x * scale)
    this.view.y = Math.round(this.y * scale)
    // 자리를 옮긴 뒤에 부른다 (말풍선이 이번 프레임의 자리를 보고 밀어야 떨리지 않는다).
    // 화면 폭 = 배경 폭 x 배율. 가장자리 하객의 말풍선은 안쪽으로 민다
    this.bubble.tick(dtMs, BACKGROUND_SOURCE_WIDTH * scale)
    // 아래쪽 캐릭터가 위쪽 캐릭터를 가린다. 끌고 있는 하객은 맨 앞에
    this.view.zIndex = this.dragging ? Number.MAX_SAFE_INTEGER : this.view.y
  }

  /**
   * 나타나는 연출: APPEAR.ms 동안 위(APPEAR.height)에서 제자리로 스르륵 내려오며(처음 빠르고 끝에서 천천히) 투명 → 불투명.
   * 이름표도 같이 나타나고, 대기 모드의 "입장 대기 중..." 말풍선은 다 내려온 뒤에 뜬다.
   */
  private appearTick(dtMs: number, scale: number) {
    this.appearMs! += dtMs
    const p = Math.min(1, this.appearMs! / this.appearDuration)
    const eased = 1 - (1 - p) ** 3 // ease-out: 끝에서 천천히 내려앉는다
    this.view.alpha = eased
    const offset = this.appearFrom * (1 - eased)
    this.view.x = Math.round(this.x * scale)
    this.view.y = Math.round((this.y - offset) * scale)
    this.view.zIndex = Math.round(this.y * scale) // 내려오는 동안에도 앞뒤 순서는 서 있을 자리 기준
    if (p >= 1) {
      this.appearMs = null
      this.view.alpha = 1
      this.bubblePending = this.waiting
    }
  }

  /** 정원에서 뺀다. 칸 텍스처(시트의 한 칸을 가리키는 작은 객체)만 지우고 시트 그림은 GuestLayer 가 Assets.unload 로 내린다 */
  destroy() {
    this.view.destroy({ children: true })
    for (const frame of this.frames) frame.destroy(false)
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
    // 누르는 영역은 몸만: 걷기 칸(192px)은 양옆이 투명이라 칸 전체로 잡으면 옆 하객 근처 빈 곳을 눌러도 그 하객이 잡혔다.
    // 캐릭터는 칸 가운데 약 절반 폭을 차지한다 (발 기준점이 0,0)
    this.view.hitArea = new Rectangle(-bodySize * HIT_WIDTH / 2, -bodySize, bodySize * HIT_WIDTH, bodySize)
    if (this.bubble.visible) this.bubblePending = true // 크기가 바뀌면 새 크기로 다시 (글자도 처음부터)
  }

  private message() {
    return this.waiting ? WAITING_TEXT : (this.data.dialogue ?? '')
  }

  private walk(dtMs: number, area: WalkArea, pickTarget?: TargetPicker) {
    if (!this.target) {
      this.idleMs -= dtMs
      if (this.idleMs > 0) return
      // 다음 목적지는 지금 자리 근처에서 (각자 자기 동네를 산책하듯).
      // 정원 전체에서 고르면 긴 정원(하객 200명이면 폰 7화면)에서는 목적지가 대부분 한쪽(위쪽 하객은 아래)이라
      // 한 방향으로만 걷고, 오래 지나면 모두 정원 가운데로 모였다. 덜 붐비는 곳 고르기는 GuestLayer 가 (pickTarget)
      this.target = pickTarget ? pickTarget({ x: this.x, y: this.y }, area) : randomTarget({ x: this.x, y: this.y }, area)
      // 끌어다 놓았거나 찾아와서 멈췄던 하객: 정지 그림에서 바로 걷는 칸부터
      if (!this.body.playing) this.body.gotoAndPlay(WALK_STILL_FRAMES)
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

    // 거의 위아래로만 갈 때는 보던 방향을 그대로 둔다
    if (Math.abs(dx) > 0.5) this.face(dx)
    if (!this.body.playing) this.body.gotoAndPlay(WALK_STILL_FRAMES) // 서 있다가 걷기 시작: 정지 칸 말고 걷는 칸부터
  }

  /** 시트는 오른쪽을 보고 걷는다 → 왼쪽(dx < 0)으로 갈 때만 좌우 반전 */
  private face(dx: number) {
    this.body.scale.x = dx < 0 ? -Math.abs(this.body.scale.x) : Math.abs(this.body.scale.x)
  }

  /** 떠 있는 말풍선의 남은 시간을 줄이고 다 되면 내린다. 언제 말할지는 GuestLayer 가 정한다 (한 번에 2명까지) */
  private talk(dtMs: number) {
    if (this.bubbleMs > 0) {
      this.bubbleMs -= dtMs
      // 말하다가 단상 가까이(talkTop 위)로 걸어 들어가면 말풍선을 내린다 — 신랑·신부를 가리지 않게
      if (this.bubbleMs <= 0 || this.y < this.talkTop) {
        this.bubbleMs = 0
        this.bubblePending = false
        this.bubble.hide()
      }
    }
  }
}

/** 지금 자리 근처(가로 ±WANDER.x, 세로 ±WANDER.y)의 무작위 지점 (걷는 영역 안으로 잘라서) */
export function randomTarget(from: { x: number; y: number }, area: WalkArea) {
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
  return {
    x: clamp(from.x + rand(-WANDER.x, WANDER.x), area.left, area.right),
    y: clamp(from.y + rand(-WANDER.y, WANDER.y), area.top, area.bottom),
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
