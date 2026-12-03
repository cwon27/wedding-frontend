import { Assets, Container, NineSliceSprite, Sprite, Text, type Texture } from 'pixi.js'
import bodyUrl from '../assets/ui/bubble-body.png'
import tailUrl from '../assets/ui/bubble-tail.png'
import { COUPLE_DEFAULT_MESSAGES } from '@wedding/api'
import { FONT, isWideStage } from '../config'

/**
 * 픽셀 말풍선 (하객, 단상 위 신랑·신부가 같이 쓴다).
 * 그림은 tools/bubble/make_bubble.py 가 만든 작은 PNG 두 장:
 *   몸통 10x10 → 나인 슬라이스로 글자 크기만큼 늘린다 (계단 모서리는 그대로)
 *   말꼬리 5x3 → 몸통 아래 가운데에 붙인다
 * 그림 1칸을 PIXEL 화면 px 로 최근접 확대해서 도트가 또렷하다.
 * 글자는 한 글자씩 나오고, 말풍선도 지금까지 나온 글자만큼 같이 커진다 (예시 방명록과 같은 방식).
 */

/** 그림 1칸 = 화면 몇 px */
const PIXEL = 2
/** 나인 슬라이스 경계 (그림 칸 수): 이 안쪽의 모서리는 늘리지 않는다. make_bubble.py 의 BODY 와 맞춘다 */
const SLICE = 3
/** 말꼬리 첫 줄이 몸통 맨 아래 테두리와 겹친다 */
const TAIL_OVERLAP = 1
/** 글자와 테두리 사이 여백 (px). 폰은 작게, PC(넓은 무대)는 넉넉하게 */
const PAD_PHONE = { x: 10, y: 6 }
const PAD_WIDE = { x: 14, y: 9 }
/** 한 글자 나오는 간격 */
const TYPE_MS = 45
const TEXT_COLOR = '#222222'

/**
 * 말풍선 최대 폭의 기준 문장들(신랑·신부 기본 멘트). 둘 중 긴 쪽이 딱 한 줄에 들어가는 폭이 최대이고, 더 긴 문장은 다음 줄로 넘어간다.
 * 글자 크기가 화면에 따라 달라서 숫자 대신 문장으로 정하고, 글자 크기마다 한 번만 재 둔다
 */
const MAX_WIDTH_SAMPLES = [COUPLE_DEFAULT_MESSAGES.groom, COUPLE_DEFAULT_MESSAGES.bride]
const maxWidthByFontSize = new Map<number, number>()

function maxTextWidth(style: { fontFamily: string[]; fontSize: number }) {
  let width = maxWidthByFontSize.get(style.fontSize)
  if (width === undefined) {
    // 신랑·신부 기본 멘트 중 긴 쪽이 한 줄에 들어가는 폭
    width = Math.max(
      ...MAX_WIDTH_SAMPLES.map((sample) => {
        const probe = new Text({ text: sample, style })
        const w = Math.ceil(probe.width)
        probe.destroy()
        return w
      }),
    )
    maxWidthByFontSize.set(style.fontSize, width)
  }
  return width
}

let art: { body: Texture; tail: Texture } | null = null

/** 정원을 그리기 전에 한 번 불러 둔다 (app.ts) */
export async function loadBubbleArt() {
  const [body, tail] = await Promise.all([Assets.load<Texture>(bodyUrl), Assets.load<Texture>(tailUrl)])
  body.source.scaleMode = 'nearest' // 작은 도트를 키울 때 흐려지지 않게
  tail.source.scaleMode = 'nearest'
  art = { body, tail }
}

export class SpeechBubble {
  /** 기준점(0, 0) = 말꼬리 끝. 캐릭터 머리 위에 이 점을 놓는다 */
  readonly view = new Container()
  private body: NineSliceSprite | null = null
  private text: Text | null = null
  private pad = PAD_PHONE
  private chars: string[] = []
  private shown = 0
  private typeMs = 0

  constructor() {
    this.view.visible = false
  }

  get visible() {
    return this.view.visible
  }

  /**
   * 말풍선을 띄우고 처음부터 한 글자씩.
   * @param size 캐릭터 화면 크기 (줄바꿈 폭의 기준, 하객과 같은 값)
   * @param zoom 글자·여백을 이만큼 키운다 (폰에서 하객보다 크게 그리는 신랑·신부). 하객은 1
   */
  show(message: string, size: number, zoom = 1) {
    if (!art) throw new Error('loadBubbleArt() 를 먼저 불러야 해요')
    this.view.removeChildren().forEach((c) => c.destroy())

    // 폰(375px)에서 11px, PC(540px)에서 15px
    const wide = isWideStage(size)
    const baseFont = wide ? Math.min(15, Math.max(12, size * 0.21)) : Math.min(12, Math.max(10, size * 0.17))
    const fontSize = Math.round(baseFont * zoom)
    const pad = wide ? PAD_WIDE : PAD_PHONE
    this.pad = { x: Math.round(pad.x * zoom), y: Math.round(pad.y * zoom) }
    // 최대 폭 = 기준 문장(신부 기본 멘트)이 딱 한 줄에 들어가는 폭. 그보다 긴 문장은 줄바꿈
    const style = {
      fontFamily: FONT,
      fontSize,
      fill: TEXT_COLOR,
      wordWrap: true,
      wordWrapWidth: maxTextWidth({ fontFamily: FONT, fontSize }) + 1, // +1: 소수점 반올림으로 기준 문장이 넘어가지 않게
      breakWords: true,
    }
    this.text = new Text({ text: '', style })
    this.body = new NineSliceSprite({ texture: art.body, leftWidth: SLICE, topHeight: SLICE, rightWidth: SLICE, bottomHeight: SLICE })
    this.body.scale.set(PIXEL)
    const tail = new Sprite(art.tail)
    tail.scale.set(PIXEL)
    tail.anchor.set(0.5, 1) // 말꼬리 끝이 (0, 0)

    this.chars = Array.from(message) // 한글·이모지를 글자 단위로 (문자열 인덱스는 이모지를 반으로 자른다)
    this.shown = 0
    this.typeMs = 0
    this.view.addChild(this.body, tail, this.text)
    this.view.visible = true
    this.reveal(1)
  }

  hide() {
    this.view.visible = false
  }

  /** 매 프레임: 경과 시간만큼 글자를 더 보여 준다 */
  tick(dtMs: number) {
    if (!this.view.visible || this.shown >= this.chars.length) return
    this.typeMs += dtMs
    const next = Math.min(this.chars.length, Math.floor(this.typeMs / TYPE_MS) + 1)
    if (next !== this.shown) this.reveal(next)
  }

  /** 글자 count 개를 보여 주고, 그 글자에 딱 맞게 말풍선 크기를 다시 맞춘다 */
  private reveal(count: number) {
    const body = this.body!
    const text = this.text!
    this.shown = count
    text.text = this.chars.slice(0, count).join('')

    // 그림 칸 단위로 늘린다 (반 칸이 생기면 도트가 뭉개진다). 모서리 3칸씩은 늘 남는다
    const cellsW = Math.max(SLICE * 2, Math.ceil((text.width + this.pad.x * 2) / PIXEL))
    const cellsH = Math.max(SLICE * 2, Math.ceil((text.height + this.pad.y * 2) / PIXEL))
    body.width = cellsW
    body.height = cellsH

    // 말꼬리 끝이 (0, 0). 몸통은 그 위 가운데. 칸 격자에 맞춰 정수 칸 위치로 둔다
    const bodyW = cellsW * PIXEL
    const bodyH = cellsH * PIXEL
    body.x = -Math.floor(cellsW / 2) * PIXEL
    body.y = -art!.tail.height * PIXEL - bodyH + TAIL_OVERLAP * PIXEL
    text.x = body.x + (bodyW - text.width) / 2
    text.y = body.y + (bodyH - text.height) / 2
  }
}
