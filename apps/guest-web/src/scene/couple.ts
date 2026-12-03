import { AnimatedSprite, Assets, Container, Rectangle, Text, Texture } from 'pixi.js'
import groomUrl from '../assets/couple/groom-idle.webp'
import brideUrl from '../assets/couple/bride-idle.webp'
import { COUPLE_FRAME_MS, COUPLE_SPOTS } from '../config'
import { FONT } from './guest'

/** 대기 애니메이션 시트: 4열 x 3행 = 12프레임, 왼쪽 위부터 오른쪽으로 읽는다 (tools/character-art 의 sheet 변환 결과) */
const COLUMNS = 4
const ROWS = 3

/** AnimatedSprite 의 속도 단위는 "60fps 기준 한 틱에 몇 프레임" 이다 */
const ANIMATION_SPEED = 1000 / COUPLE_FRAME_MS / 60

interface Person {
  sprite: AnimatedSprite
  nameTag: Text
  frameHeight: number
  spot: { x: number; y: number }
}

/**
 * 단상 위에 서 있는 신랑·신부. 걷지 않고 제자리에서 대기 애니메이션만 반복한다.
 * 위치는 하객처럼 배경 원본 좌표로 들고 있다가 화면 배율을 곱해 그린다.
 */
export class CoupleLayer {
  readonly view = new Container()
  private readonly people: Person[]
  private size = 0

  private constructor(people: Person[]) {
    this.people = people
    for (const p of people) this.view.addChild(p.sprite, p.nameTag)
  }

  static async create(names: { groom: string; bride: string }) {
    const [groom, bride] = await Promise.all([Assets.load<Texture>(groomUrl), Assets.load<Texture>(brideUrl)])
    return new CoupleLayer([
      person(groom, names.groom, COUPLE_SPOTS.groom, 0),
      // 신부는 반 바퀴 늦게 시작해서 둘이 똑같이 움직이지 않게 한다
      person(bride, names.bride, COUPLE_SPOTS.bride, (COLUMNS * ROWS) / 2),
    ])
  }

  /** 매 프레임 호출. scale = 화면 px / 배경 원본 px, size = 캐릭터 화면 크기 (하객과 같은 값) */
  tick(scale: number, size: number) {
    for (const p of this.people) {
      if (size !== this.size) {
        p.sprite.scale.set(size / p.frameHeight)
        p.nameTag.style.fontSize = Math.max(10, Math.round(size * 0.2))
      }
      p.sprite.x = p.nameTag.x = Math.round(p.spot.x * scale)
      p.sprite.y = Math.round(p.spot.y * scale)
      p.nameTag.y = p.sprite.y + 2
    }
    this.size = size
  }
}

function person(sheet: Texture, name: string, spot: { x: number; y: number }, startFrame: number): Person {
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
    style: { fontFamily: FONT, fontWeight: '700', fill: '#ffffff', stroke: { color: '#000000', width: 3 } },
  })
  nameTag.anchor.set(0.5, 0)
  return { sprite, nameTag, frameHeight: h, spot }
}
