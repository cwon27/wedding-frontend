import { Assets, Container, NineSliceSprite, Sprite, Text, type Texture } from 'pixi.js'
import bodyUrl from '../assets/ui/bubble-body.png'
import tailUrl from '../assets/ui/bubble-tail.png'
import { CHARACTER_DIALOGUE_MAX_LENGTH, COUPLE_DEFAULT_MESSAGES } from '@wedding/api'
import { BUBBLE_EDGE_MARGIN, FONT, isWideStage } from '../config'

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

/** 말풍선 글자 스타일과 여백 (화면 크기에 따라 폰/PC) */
function bubbleStyle(size: number, zoom: number) {
  // 폰(375px)에서 11px, PC(540px)에서 15px
  const wide = isWideStage(size)
  const baseFont = wide ? Math.min(15, Math.max(12, size * 0.21)) : Math.min(12, Math.max(10, size * 0.17))
  const fontSize = Math.round(baseFont * zoom)
  const basePad = wide ? PAD_WIDE : PAD_PHONE
  const pad = { x: Math.round(basePad.x * zoom), y: Math.round(basePad.y * zoom) }
  // 최대 폭 = 기준 문장(신부 기본 멘트)이 딱 한 줄에 들어가는 폭. 그보다 긴 문장은 줄바꿈
  const style = {
    fontFamily: FONT,
    fontSize,
    fill: TEXT_COLOR,
    wordWrap: true,
    wordWrapWidth: maxTextWidth({ fontFamily: FONT, fontSize }) + 1, // +1: 소수점 반올림으로 기준 문장이 넘어가지 않게
    breakWords: true,
  }
  return { style, pad }
}

/** 글자 폭 + 여백을 그림 칸 단위로 올린 몸통 폭(px). 반 칸이 생기면 도트가 뭉개져서 칸 단위로 늘린다 */
function bodyCells(textWidth: number, padX: number) {
  return Math.max(SLICE * 2, Math.ceil((textWidth + padX * 2) / PIXEL))
}

/**
 * 가장 긴 하객 메시지(CHARACTER_DIALOGUE_MAX_LENGTH 자)를 띄웠을 때 말풍선 높이 (화면 px, 말꼬리 끝부터 몸통 위까지).
 * 하객이 단상 위 신랑·신부를 말풍선으로 가리지 않게 걷는 영역의 위쪽 끝을 정할 때 쓴다 (app.ts). 그림을 불러온 뒤에 부른다
 */
export function maxBubbleHeight(size: number, zoom = 1) {
  const { style, pad } = bubbleStyle(size, zoom)
  const probe = new Text({ text: '가'.repeat(CHARACTER_DIALOGUE_MAX_LENGTH), style }) // 한글이 가장 넓어 줄이 가장 많이 생긴다
  const cellsH = Math.max(SLICE * 2, Math.ceil((probe.height + pad.y * 2) / PIXEL))
  probe.destroy()
  return cellsH * PIXEL + (art!.tail.height - TAIL_OVERLAP) * PIXEL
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
  /** 가운데 놓았을 때 몸통의 왼쪽 끝(말꼬리 끝 기준)과 폭. 화면 가장자리에서 밀 때 기준 */
  private bodyLeft = 0
  private bodyWidth = 0
  /** 화면 안으로 들이려고 몸통·글자를 옆으로 민 거리 (px). 말꼬리는 그대로 */
  private shift = 0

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

    const { style, pad } = bubbleStyle(size, zoom)
    this.pad = pad
    this.text = new Text({ text: '', style })
    this.body = new NineSliceSprite({ texture: art.body, leftWidth: SLICE, topHeight: SLICE, rightWidth: SLICE, bottomHeight: SLICE })
    this.body.scale.set(PIXEL)
    const tail = new Sprite(art.tail)
    tail.scale.set(PIXEL)
    tail.anchor.set(0.5, 1) // 말꼬리 끝이 (0, 0)

    this.shift = 0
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

  /**
   * 매 프레임: 경과 시간만큼 글자를 더 보여 주고, 화면 밖으로 나가는 몸통을 안으로 민다.
   * @param screenWidth 화면 폭. 주면 몸통이 양쪽 가장자리에서 BUBBLE_EDGE_MARGIN 안쪽에 들어오게 옆으로 민다
   */
  tick(dtMs: number, screenWidth?: number) {
    if (!this.view.visible) return
    if (this.shown < this.chars.length) {
      this.typeMs += dtMs
      const next = Math.min(this.chars.length, Math.floor(this.typeMs / TYPE_MS) + 1)
      if (next !== this.shown) this.reveal(next)
    }
    if (screenWidth !== undefined) this.keepInside(screenWidth)
  }

  /**
   * 캐릭터가 화면 가장자리에 있으면 몸통만 안쪽으로 민다. 말꼬리는 캐릭터 머리 위 그대로라 누가 말하는지 알 수 있다.
   * 말꼬리가 몸통의 계단 모서리 밖으로 나가지 않는 만큼만 민다 (캐릭터는 벽 안쪽만 걸어서 실제로는 늘 다 들어온다).
   *
   * 미는 거리는 화면 px 단위다 — 캐릭터가 1px 걸으면 정확히 1px 반대로 밀어 몸통이 가장자리에 가만히 있게.
   * 예전에는 그림 칸(2px) 단위로 밀어서, 캐릭터가 1px 걸을 때마다 몸통이 1px 갔다가 2px 되돌아와 덜덜 떨렸다.
   * 도트가 뭉개지지 않으려면 몸통의 "크기" 만 칸 단위면 된다 (위치는 정수 px 이면 또렷하다).
   * 부르기 전에 이번 프레임의 캐릭터 위치를 먼저 넣어야 한다 — 한 프레임 늦은 위치로 밀면 그만큼 또 떨린다
   */
  private keepInside(screenWidth: number) {
    if (!this.body) return
    const tipX = this.view.getGlobalPosition().x // 말꼬리 끝의 화면 x
    const left = tipX + this.bodyLeft
    let shift = 0
    if (left < BUBBLE_EDGE_MARGIN) shift = BUBBLE_EDGE_MARGIN - left
    else if (left + this.bodyWidth > screenWidth - BUBBLE_EDGE_MARGIN) shift = screenWidth - BUBBLE_EDGE_MARGIN - (left + this.bodyWidth)
    const corner = (SLICE + 1) * PIXEL // 모서리 칸 + 말꼬리 반 폭 여유
    shift = Math.round(Math.max(corner - this.bodyLeft - this.bodyWidth, Math.min(-this.bodyLeft - corner, shift)))
    if (shift !== this.shift) {
      this.shift = shift
      this.place()
    }
  }

  /** 몸통과 글자를 (가운데 위치 + 민 거리)에 놓는다 */
  private place() {
    const body = this.body!
    const text = this.text!
    body.x = this.bodyLeft + this.shift
    text.x = body.x + (this.bodyWidth - text.width) / 2
  }

  /** 글자 count 개를 보여 주고, 그 글자에 딱 맞게 말풍선 크기를 다시 맞춘다 */
  private reveal(count: number) {
    const body = this.body!
    const text = this.text!
    this.shown = count
    text.text = this.chars.slice(0, count).join('')

    // 그림 칸 단위로 늘린다 (반 칸이 생기면 도트가 뭉개진다). 모서리 3칸씩은 늘 남는다
    const cellsW = bodyCells(text.width, this.pad.x)
    const cellsH = Math.max(SLICE * 2, Math.ceil((text.height + this.pad.y * 2) / PIXEL))
    body.width = cellsW
    body.height = cellsH

    // 말꼬리 끝이 (0, 0). 몸통은 그 위 가운데. 칸 격자에 맞춰 정수 칸 위치로 둔다
    const bodyH = cellsH * PIXEL
    this.bodyLeft = -Math.floor(cellsW / 2) * PIXEL
    this.bodyWidth = cellsW * PIXEL
    body.y = -art!.tail.height * PIXEL - bodyH + TAIL_OVERLAP * PIXEL
    text.y = body.y + (bodyH - text.height) / 2
    this.place()
  }
}
