import { Assets, Container, type Texture } from 'pixi.js'
import type { Character } from '@wedding/api'
import { FOCUS_HOLD_MS, FRONT_ROW_GUESTS, GUEST_SPACING, GUEST_TALK, IMAGE_LOAD_CONCURRENCY, SPACING_CANDIDATES, WAITING_SPOT } from '../config'
import { type Appear, GuestSprite, randomTarget, type WalkArea } from './guest'

/**
 * 정원에 보일 캐릭터: 걷기 시트까지 완성됐거나, 후보를 골라 걷기 시트를 기다리는 중(정지 그림으로 대기).
 * 후보를 고르기 전(이름이 없음), 실패, 삭제 표시는 보이지 않는다 (삭제는 다른 하객 화면에서도 10초 안에 빠진다).
 */
const isVisible = (c: Character) =>
  !c.deleted &&
  c.name !== null &&
  ((c.status === 'complete' && c.sprite !== null) || (c.status === 'pending_sprite' && c.imageUrl !== null))

/** 걷기 시트 또는 (대기 중이면) 고른 정지 그림 */
const imageOf = (c: Character) => (c.status === 'complete' ? c.sprite!.url : c.imageUrl!)

const rand = (min: number, max: number) => min + Math.random() * (max - min)

/** 보이는 화면에서 위아래로 이만큼(화면 수) 안의 하객 그림을 받는다 (걸어서 들어오거나 조금 스크롤해도 미리 있게) */
const LOAD_SCREENS = 0.5
/** 이만큼(화면 수) 넘게 멀어진 하객 그림은 내린다. LOAD_SCREENS 보다 커야 경계에서 받았다 내렸다를 반복하지 않는다 */
const UNLOAD_SCREENS = 1

/** 지금 보이는 세로 범위 (배경 원본 좌표) */
export interface ViewRange {
  top: number
  bottom: number
}

/**
 * 정원의 하객 한 명. 그림이 없어도(멀리 있어서 아직 안 받았거나 내렸어도) 자리는 늘 기억한다.
 * 그림이 있을 때만 sprite 가 있고, 그동안은 sprite 가 자리를 들고 걷는다.
 */
interface Guest {
  data: Character
  /** 자리 (배경 원본 좌표). NaN 이면 아직 안 정함 (placeNewGuests) */
  x: number
  y: number
  sprite: GuestSprite | null
  /** sprite 가 쓰는 그림 주소 (내릴 때 Assets.unload 에 쓴다) */
  imageUrl: string | null
  loading: boolean
  /** 그림을 받아 그릴 때 나타나는 방식. 새로 온 하객은 drop, 원래 있던 하객·다시 그릴 때는 fade, 대기 → 걷기는 none */
  appear: Appear
  /** 그림이 그려지면 말풍선을 띄운다 (방금 만든 내 캐릭터) */
  sayWhenShown: boolean
  /** 그림이 그려지면 이만큼 멈춰 서 있는다 (방명록 목록에서 찾아왔는데 아직 그림이 없을 때) */
  holdWhenShownMs: number
}

/**
 * 두 자리가 겹친 정도: 발 위치 사이를 GUEST_SPACING 타원으로 잰 거리. 1 보다 작으면 겹쳤다.
 * 사람은 옆으로 붙어 서면 몸이 겹쳐 보이고, 앞뒤로는 조금 붙어도 앞사람이 뒷사람 아래쪽만 가려서 가로·세로 기준을 따로 둔다
 */
const spacing = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot((a.x - b.x) / GUEST_SPACING.x, (a.y - b.y) / GUEST_SPACING.y)

/** 그려야 할 그림이 지금 그림과 다르다 (아직 없음, 또는 대기 그림 → 걷기 시트) */
const needsImage = (g: Guest) => g.imageUrl !== imageOf(g.data)

/**
 * 하객 캐릭터 전체. 서버에서 받은 변경분을 반영하고 매 프레임 움직인다.
 *
 * **가까운 하객만 그림을 올린다**: 걷기 시트(768x576)는 그래픽 메모리를 1장에 약 1.7MB 차지해서, 200명을 다 올리면 약 340MB 다
 * (저사양 폰은 화면을 버린다). 그래서 보이는 화면에서 위아래 LOAD_SCREENS 화면 안의 하객만 그림을 받아 그리고,
 * UNLOAD_SCREENS 화면 넘게 멀어지면 내린다. 내린 하객은 자리만 기억하고 멈춰 있다가, 다시 가까워지면 그 자리에서 나타난다.
 * 다시 받을 때는 브라우저 캐시(R2 의 1년 immutable)에서 온다.
 */
export class GuestLayer {
  readonly view = new Container({ sortableChildren: true })
  private readonly guests = new Map<string, Guest>()
  /** 그림을 받을 차례를 기다리는 하객 id. 보이는 화면에 가까운 하객부터 받는다 */
  private readonly wanted = new Set<string>()
  private loadingCount = 0
  private viewCenter = 0
  /** 첫 목록을 반영했는지. 그 뒤에 목록에 새로 나타난 하객만 위에서 떨어진다 */
  private firstListApplied = false
  /** 다음 하객이 말하기 시작할 때까지 남은 시간 */
  private nextTalkMs = GUEST_TALK.firstMs
  private area: () => WalkArea = () => ({ left: 0, right: 0, top: 0, bottom: 0, talkTop: 0 })

  /** 정원에 보여야 하는 하객 수 (그림이 없는 하객 포함). 정원 길이는 이 수로 정한다 */
  get count() {
    return this.guests.size
  }

  /** 지금 그래픽 메모리에 올린 하객 수 (그림이 있는 하객) */
  get shownCount() {
    let n = 0
    for (const g of this.guests.values()) if (g.sprite) n++
    return n
  }

  /**
   * 서버에서 받은 캐릭터를 반영한다. 하객 수(count)는 바로 바뀌고, 그림은 가까운 하객부터 뒤에서 받는다.
   * 새 하객의 자리는 app 이 정원 길이를 맞춘 뒤 placeNewGuests() 로 정한다 (늘리기 전의 짧은 정원에 세우면 위쪽에 몰렸다).
   * @param area 걸을 수 있는 영역 (그때그때 정원 길이로 다시 계산되게 함수로)
   */
  apply(characters: Character[], area: () => WalkArea) {
    this.area = area
    for (const c of characters) {
      const guest = this.guests.get(c.id)
      if (!isVisible(c)) {
        if (guest) this.remove(c.id)
        continue
      }
      if (!guest) {
        // 정원을 보는 동안 새로 온 하객만 떨어진다 (처음 들어올 때 이미 있던 하객은 제자리에서 페이드인)
        const appear: Appear = this.firstListApplied ? 'drop' : 'fade'
        this.guests.set(c.id, {
          data: c, x: NaN, y: NaN, sprite: null, imageUrl: null, loading: false, appear, sayWhenShown: false, holdWhenShownMs: 0,
        })
        continue
      }
      const wasWaiting = guest.data.status !== 'complete'
      guest.data = c
      // 대기 중이던 캐릭터의 걷기 시트가 완성됐다: 새 그림을 받으면 같은 자리에서 걷는 캐릭터로 바꾼다 (그때까지 대기 그림 그대로)
      if (wasWaiting && c.status === 'complete') guest.appear = 'none'
      else guest.sprite?.update(c)
    }
    this.firstListApplied = true
  }

  /** 이 하객이 다닐 수 있는 영역. 대부분은 정원 전체, FRONT_ROW_GUESTS 만 신랑·신부 바로 아래 띠 */
  areaOf(id: string, area: WalkArea): WalkArea {
    const row = FRONT_ROW_GUESTS[id]
    if (!row) return area
    return { ...area, bottom: Math.min(area.bottom, area.top + row.depth), talkTop: area.talkTop + row.talkGap }
  }

  /** 새 하객의 자리를 정한다. 대기 중이면 꽃길 가운데, 그 외는 정원 아무 곳 */
  placeNewGuests() {
    for (const guest of this.guests.values()) {
      if (!Number.isNaN(guest.x)) continue
      const area = this.areaOf(guest.data.id, this.area())
      if (guest.data.status !== 'complete') {
        guest.x = WAITING_SPOT.x + rand(-WAITING_SPOT.spreadX, WAITING_SPOT.spreadX)
        guest.y = WAITING_SPOT.y + rand(-WAITING_SPOT.spreadY, WAITING_SPOT.spreadY)
      } else {
        // 정원 아무 곳 중 이웃과 가장 먼 곳 (처음부터 겹쳐 서지 않게)
        const spot = this.leastCrowded(
          () => ({ x: rand(area.left, area.right), y: rand(area.top, area.bottom) }),
          guest,
        )
        guest.x = spot.x
        guest.y = spot.y
      }
    }
  }

  /**
   * 후보 SPACING_CANDIDATES 곳을 뽑아 가장 가까운 이웃과의 거리(spacing)가 가장 먼 곳. 겹치지 않는 후보가 나오면 바로 쓴다.
   * 하객 수 x 후보 수만큼 재지만, 목적지는 하객마다 몇 초에 한 번 고르고 200명이라도 한 번에 1200번 남짓이라 가볍다
   */
  private leastCrowded(candidate: () => { x: number; y: number }, self: Guest) {
    let best = candidate()
    let bestScore = -1
    for (let i = 0; i < SPACING_CANDIDATES; i++) {
      const spot = i === 0 ? best : candidate()
      const score = this.nearestSpacing(spot, self)
      if (score > bestScore) {
        best = spot
        bestScore = score
      }
      if (score >= 1) break
    }
    return best
  }

  /** spot 에서 가장 가까운 다른 하객까지의 spacing (아직 자리를 안 정한 하객은 빼고) */
  private nearestSpacing(spot: { x: number; y: number }, self: Guest) {
    let nearest = Infinity
    for (const other of this.guests.values()) {
      if (other === self || Number.isNaN(other.x)) continue
      nearest = Math.min(nearest, spacing(spot, other))
    }
    return nearest
  }

  /** 하객을 손가락으로 누르면 부른다 (app 이 끌기를 처리한다). 대기 중이거나 나타나는 중이면 부르지 않는다 */
  onPress: ((sprite: GuestSprite, global: { x: number; y: number }) => void) | null = null

  /**
   * 방명록 목록에서 하객을 눌렀을 때: 그 하객을 멈춰 세우고 말풍선을 띄운다.
   * 그림이 아직 없으면(멀어서 안 받았거나 내렸음) 자리는 그대로 멈춰 있으니, 스크롤해서 가까워져 그려지는 순간에 멈춤 + 말풍선.
   * @returns 그 하객의 자리 (배경 원본 좌표). 정원에 없으면 null
   */
  focus(id: string): { x: number; y: number } | null {
    const guest = this.guests.get(id)
    if (!guest || Number.isNaN(guest.x)) return null
    if (guest.sprite && !needsImage(guest)) {
      guest.sprite.hold(FOCUS_HOLD_MS)
      guest.sprite.say(FOCUS_HOLD_MS)
    } else {
      guest.holdWhenShownMs = FOCUS_HOLD_MS
      guest.sayWhenShown = true
    }
    return { x: guest.x, y: guest.y }
  }

  /** 특정 캐릭터의 말풍선을 띄운다 (방금 만든 내 캐릭터 등). 아직 그림이 없으면 그려지는 순간에 */
  say(id: string) {
    const guest = this.guests.get(id)
    if (!guest) return
    if (guest.sprite && !needsImage(guest)) guest.sprite.say(6000)
    else guest.sayWhenShown = true
  }

  /**
   * @param view         지금 보이는 세로 범위 (배경 원본 좌표). 이 근처 하객만 그림을 올린다
   * @param screenHeight 화면 높이 (화면 안에 보이는 하객 중에서 말할 사람을 고른다)
   */
  tick(dtMs: number, area: WalkArea, scale: number, size: number, view: ViewRange, screenHeight: number) {
    const height = view.bottom - view.top
    const near = { top: view.top - height * LOAD_SCREENS, bottom: view.bottom + height * LOAD_SCREENS }
    const far = { top: view.top - height * UNLOAD_SCREENS, bottom: view.bottom + height * UNLOAD_SCREENS }
    this.viewCenter = (view.top + view.bottom) / 2

    // 다음 목적지: 지금 자리 근처 후보 중 이웃과 가장 먼 곳
    const pickFor = (guest: Guest) => (from: { x: number; y: number }, a: WalkArea) =>
      this.leastCrowded(() => randomTarget(from, a), guest)
    for (const [id, guest] of this.guests) {
      if (Number.isNaN(guest.x)) continue
      if (guest.sprite) {
        guest.sprite.tick(dtMs, this.areaOf(id, area), scale, size, pickFor(guest))
        const { x, y } = guest.sprite.position
        guest.x = x
        guest.y = y
        if (y < far.top || y > far.bottom) {
          this.dropImage(guest) // 멀어졌다: 그림을 내리고 자리만 기억
          continue
        }
      }
      if (!guest.loading && needsImage(guest) && guest.y >= near.top && guest.y <= near.bottom) this.wanted.add(id)
    }
    this.pump()
    this.directTalk(dtMs, screenHeight)
    this.separate(dtMs)
  }

  /** 겹침 확인 간격. 매 프레임 할 일이 아니다 (하객 50명이면 1200번 남짓 비교) */
  private separateMs = 0
  /**
   * 그림이 있는(가까운) 하객 중 서 있는데 다른 하객과 겹친(spacing < 1) 하객은 쉬는 시간을 줄여 곧 덜 붐비는 쪽으로 걷게 한다.
   * 밀어내지 않고 걸어서 비키게 한 이유: 걷는 동작 없이 미끄러지면 어색하다. 끌어다 놓은 하객도 잠시 서 있다가 비켜 간다
   */
  private separate(dtMs: number) {
    this.separateMs -= dtMs
    if (this.separateMs > 0) return
    this.separateMs = 500
    const shown = [...this.guests.values()].filter((g) => g.sprite && g.sprite.draggable)
    for (const guest of shown) {
      if (!guest.sprite!.standing) continue
      if (shown.some((other) => other !== guest && spacing(guest, other) < 1)) guest.sprite!.moveSoon()
    }
  }

  /**
   * 하객 말풍선은 정원 전체에서 한 번에 GUEST_TALK.max 명까지 (예시 방명록처럼). 자리가 비면 잠깐 쉬었다가
   * 화면 안에 보이는 하객 중 무작위로 한 명을 골라 말하게 한다 — 말하는 하객이 계속 바뀐다.
   * 탭해서 띄운 말풍선과 "입장 대기 중..." 은 이 수와 상관없이 뜬다.
   */
  private directTalk(dtMs: number, screenHeight: number) {
    this.nextTalkMs -= dtMs
    if (this.nextTalkMs > 0) return
    const shown = [...this.guests.values()].flatMap((g) => (g.sprite ? [g.sprite] : []))
    if (shown.filter((s) => s.talking).length >= GUEST_TALK.max) {
      this.nextTalkMs = 300 // 자리가 날 때까지 자주 확인
      return
    }
    const candidates = shown.filter((s) => s.canTalk && !s.talking && s.onScreen(screenHeight))
    if (candidates.length > 0) {
      candidates[Math.floor(Math.random() * candidates.length)].say(GUEST_TALK.showMs)
    }
    this.nextTalkMs = rand(GUEST_TALK.gapMs.min, GUEST_TALK.gapMs.max)
  }

  /** 받는 중인 그림이 IMAGE_LOAD_CONCURRENCY 장보다 적으면, 기다리는 하객 중 보이는 화면에 가장 가까운 하객부터 받는다 */
  private pump() {
    while (this.loadingCount < IMAGE_LOAD_CONCURRENCY && this.wanted.size > 0) {
      let nearestId: string | null = null
      let nearestDistance = Infinity
      for (const id of this.wanted) {
        const guest = this.guests.get(id)
        if (!guest || guest.loading || !needsImage(guest)) {
          this.wanted.delete(id)
          continue
        }
        const distance = Math.abs(guest.y - this.viewCenter)
        if (distance < nearestDistance) {
          nearestDistance = distance
          nearestId = id
        }
      }
      if (nearestId === null) return
      this.wanted.delete(nearestId)
      void this.load(nearestId, this.guests.get(nearestId)!)
    }
  }

  private async load(id: string, guest: Guest) {
    guest.loading = true
    this.loadingCount++
    const url = imageOf(guest.data)
    try {
      const image = await Assets.load<Texture>(url)
      // 받는 사이 삭제됐거나 그림이 또 바뀌었으면 쓰지 않는다 (필요하면 다음 tick 에 새로 받는다)
      if (this.guests.get(id) !== guest || imageOf(guest.data) !== url) {
        void Assets.unload(url)
        return
      }
      const appear = guest.appear
      this.dropImage(guest) // 대기 그림 → 걷기 시트로 바꾸는 경우 (자리는 guest.x/y 에 남아 있다)
      const sprite = new GuestSprite(guest.data, image, this.area(), { x: guest.x, y: guest.y }, appear)
      guest.sprite = sprite
      sprite.view.on('pointerdown', (e) => {
        if (sprite.draggable) this.onPress?.(sprite, { x: e.global.x, y: e.global.y })
      })
      if (guest.holdWhenShownMs > 0) {
        sprite.hold(guest.holdWhenShownMs)
        guest.holdWhenShownMs = 0
      }
      guest.imageUrl = url
      guest.appear = 'fade' // 멀어졌다 돌아와 다시 그릴 때는 제자리에서 페이드인
      this.view.addChild(sprite.view)
      if (guest.sayWhenShown) {
        guest.sayWhenShown = false
        sprite.say(6000)
      }
    } catch (e) {
      console.warn('캐릭터 이미지를 불러오지 못했어요', id, e)
    } finally {
      guest.loading = false
      this.loadingCount--
    }
  }

  /** 그림을 내린다 (그래픽 메모리 해제). 자리는 남는다 */
  private dropImage(guest: Guest) {
    if (!guest.sprite) return
    guest.sprite.destroy()
    guest.sprite = null
    if (guest.imageUrl) void Assets.unload(guest.imageUrl)
    guest.imageUrl = null
  }

  private remove(id: string) {
    const guest = this.guests.get(id)
    if (!guest) return
    this.dropImage(guest)
    this.guests.delete(id)
    this.wanted.delete(id)
  }
}
