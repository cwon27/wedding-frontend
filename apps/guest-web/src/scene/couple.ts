import { COUPLE_DEFAULT_MESSAGES } from '@wedding/api'
import { AnimatedSprite, Assets, Container, Rectangle, Text, Texture } from 'pixi.js'
import groomUrl from '../assets/couple/groom-idle.webp'
import brideUrl from '../assets/couple/bride-idle.webp'
import { COUPLE_BUBBLE_GAP_MS, COUPLE_BUBBLE_MS, COUPLE_FRAME_MS, COUPLE_PHONE_SCALE, COUPLE_SPOTS, isWideStage } from '../config'
import { SpeechBubble } from './bubble'
import { NAME_STYLE, nameFontSize } from './guest'

/** 대기 애니메이션 시트: 4열 x 3행 = 12프레임, 왼쪽 위부터 오른쪽으로 읽는다 (tools/character-art 의 sheet 변환 결과) */
const COLUMNS = 4
const ROWS = 3

/** AnimatedSprite 의 속도 단위는 "60fps 기준 한 틱에 몇 프레임" 이다 */
const ANIMATION_SPEED = 1000 / COUPLE_FRAME_MS / 60

interface Person {
  sprite: AnimatedSprite
  nameTag: Text
  bubble: SpeechBubble
  frameHeight: number
  spot: { x: number; y: number }
  /** 번갈아 말할 멘트: [기본 멘트, 관리자 멘트(있으면)] */
  lines: string[]
  nextLine: number
}

/** 이만큼(px) 넘게 움직였다 뗀 것은 스크롤 드래그로 보고 탭으로 치지 않는다 */
const TAP_SLOP = 10

export interface CoupleOptions {
  names: { groom: string; bride: string }
  /** 관리자가 넣은 멘트 (없으면 null) */
  messages: { groom: string | null; bride: string | null }
  /** 신랑을 눌렀을 때 (방명록 목록 열기) */
  onGroomTap: () => void
  /** 신부를 눌렀을 때 (웨딩 갤러리 열기) */
  onBrideTap: () => void
}

/**
 * 단상 위에 서 있는 신랑·신부. 걷지 않고 제자리에서 대기 애니메이션만 반복한다.
 * 위치는 하객처럼 배경 원본 좌표로 들고 있다가 화면 배율을 곱해 그린다.
 */
export class CoupleLayer {
  readonly view = new Container()
  private readonly people: Person[]
  private size = 0

  /** 입장하기 전에는 말하지 않는다 (입장 화면 뒤에서 이미 말하고 있으면 들어오자마자 말풍선이 떠 있다) */
  private talking = false
  /** 말풍선 순서: 신랑 → 신부 → 신랑 … 한 명씩만 말해서 겹치지 않는다 */
  private speaker = 0
  private speaking = false
  /** 지금 상태(말하는 중 / 쉬는 중)가 끝날 때까지 남은 시간 */
  private phaseMs = COUPLE_BUBBLE_GAP_MS

  private constructor(people: Person[]) {
    this.people = people
    for (const p of people) this.view.addChild(p.sprite, p.nameTag, p.bubble.view)
  }

  static async create({ names, messages, onGroomTap, onBrideTap }: CoupleOptions) {
    const [groom, bride] = await Promise.all([Assets.load<Texture>(groomUrl), Assets.load<Texture>(brideUrl)])
    const layer = new CoupleLayer([
      person(groom, names.groom, COUPLE_SPOTS.groom, 0, [COUPLE_DEFAULT_MESSAGES.groom, messages.groom]),
      // 신부는 반 바퀴 늦게 시작해서 둘이 똑같이 움직이지 않게 한다
      person(bride, names.bride, COUPLE_SPOTS.bride, (COLUMNS * ROWS) / 2, [COUPLE_DEFAULT_MESSAGES.bride, messages.bride]),
    ])
    onTap(layer.people[0].sprite, onGroomTap)
    onTap(layer.people[1].sprite, onBrideTap)
    return layer
  }

  /** 매 프레임 호출. scale = 화면 px / 배경 원본 px, size = 캐릭터 화면 크기 (하객과 같은 값) */
  tick(dtMs: number, scale: number, size: number) {
    this.talk(dtMs, size)
    // 폰은 하객보다 크게. 폰/PC 구분과 이름표 크기는 하객 기준(size)을 그대로 쓴다
    const bodySize = this.bodySize(size)
    for (const p of this.people) {
      p.bubble.tick(dtMs)
      if (size !== this.size) {
        p.sprite.scale.set(bodySize / p.frameHeight)
        p.nameTag.style.fontSize = nameFontSize(size)
      }
      p.sprite.x = p.nameTag.x = p.bubble.view.x = Math.round(p.spot.x * scale)
      p.sprite.y = Math.round(p.spot.y * scale)
      p.nameTag.y = p.sprite.y + 2
      p.bubble.view.y = p.sprite.y - bodySize - 4 // 머리 위 (하객 말풍선과 같은 높이)
    }
    this.size = size
  }

  /** 신랑·신부 그림 크기: 폰은 하객의 COUPLE_PHONE_SCALE 배, PC 는 하객과 같게 */
  private bodySize(size: number) {
    return isWideStage(size) ? size : Math.round(size * COUPLE_PHONE_SCALE)
  }

  /** 입장했을 때 부른다: delayMs 뒤에 신랑부터 말하기 시작 */
  startTalking(delayMs: number) {
    this.people.forEach((p) => p.bubble.hide())
    this.speaker = 0
    this.speaking = false
    this.phaseMs = delayMs
    this.talking = true
  }

  /** 말하기(COUPLE_BUBBLE_MS) → 쉬기(COUPLE_BUBBLE_GAP_MS) → 다음 사람 말하기 … */
  private talk(dtMs: number, size: number) {
    if (!this.talking) return
    this.phaseMs -= dtMs
    if (this.phaseMs > 0) return

    if (this.speaking) {
      this.people[this.speaker].bubble.hide()
      this.speaker = (this.speaker + 1) % this.people.length
      this.speaking = false
      this.phaseMs = COUPLE_BUBBLE_GAP_MS
      return
    }
    // 각자 자기 멘트를 번갈아: 기본 → 관리자 멘트 → 기본 … (관리자 멘트가 없으면 기본만)
    const p = this.people[this.speaker]
    p.bubble.show(p.lines[p.nextLine], size, isWideStage(size) ? 1 : COUPLE_PHONE_SCALE)
    p.nextLine = (p.nextLine + 1) % p.lines.length
    this.speaking = true
    this.phaseMs = COUPLE_BUBBLE_MS
  }
}

/** 손가락·마우스 모두 pointer 이벤트라 탭도 클릭과 같이 처리된다. 정원을 스크롤하려고 끌다가 뗀 것은 제외 */
function onTap(sprite: AnimatedSprite, handler: () => void) {
  let downAt: { x: number; y: number } | null = null
  sprite.eventMode = 'static'
  sprite.cursor = 'pointer'
  sprite.on('pointerdown', (e) => (downAt = { x: e.global.x, y: e.global.y }))
  sprite.on('pointertap', (e) => {
    if (downAt && Math.hypot(e.global.x - downAt.x, e.global.y - downAt.y) <= TAP_SLOP) handler()
    downAt = null
  })
}

function person(
  sheet: Texture,
  name: string,
  spot: { x: number; y: number },
  startFrame: number,
  lines: (string | null)[],
): Person {
  // 192px 프레임을 화면에서 줄여 그리므로 부드럽게 (하객의 sliceSheet 와 같은 이유)
  sheet.source.scaleMode = 'linear'
  const w = sheet.width / COLUMNS
  const h = sheet.height / ROWS
  const frames = Array.from(
    { length: COLUMNS * ROWS },
    (_, i) => new Texture({ source: sheet.source, frame: new Rectangle((i % COLUMNS) * w, Math.floor(i / COLUMNS) * h, w, h) }),
  )

  const sprite = new AnimatedSprite(frames)
  sprite.anchor.set(0.5, 1) // 발 위치가 기준점
  sprite.animationSpeed = ANIMATION_SPEED
  sprite.gotoAndPlay(startFrame)

  const nameTag = new Text({
    text: name,
    style: NAME_STYLE,
  })
  nameTag.anchor.set(0.5, 0)
  const bubble = new SpeechBubble()
  return { sprite, nameTag, bubble, frameHeight: h, spot, lines: lines.filter((l): l is string => !!l), nextLine: 0 }
}
