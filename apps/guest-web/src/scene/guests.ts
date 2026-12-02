import { Assets, Container, type Texture } from 'pixi.js'
import type { Character } from '@wedding/api'
import { GuestSprite, type WalkArea } from './guest'

/**
 * 정원에 보일 캐릭터: 걷기 시트까지 완성됐거나, 후보를 골라 걷기 시트를 기다리는 중(정지 그림으로 대기).
 * 후보를 고르기 전(이름이 없음), 실패, 숨김은 보이지 않는다.
 */
const isVisible = (c: Character) =>
  !c.hidden &&
  c.name !== null &&
  ((c.status === 'complete' && c.sprite !== null) || (c.status === 'pending_sprite' && c.imageUrl !== null))

/** 걷기 시트 또는 (대기 중이면) 고른 정지 그림 */
const imageOf = (c: Character) => (c.status === 'complete' ? c.sprite!.url : c.imageUrl!)

/** 하객 캐릭터 전체. 서버에서 받은 변경분을 반영하고 매 프레임 움직인다 */
export class GuestLayer {
  readonly view = new Container({ sortableChildren: true })
  private readonly guests = new Map<string, GuestSprite>()
  private readonly loading = new Set<string>()

  get count() {
    return this.guests.size + this.loading.size
  }

  /** 서버에서 받은 캐릭터를 추가/갱신/제거한다 */
  async apply(characters: Character[], area: WalkArea) {
    await Promise.all(characters.map((c) => this.applyOne(c, area)))
  }

  /** 특정 캐릭터의 말풍선을 띄운다 (방금 만든 내 캐릭터 등) */
  say(id: string) {
    this.guests.get(id)?.say(6000)
  }

  tick(dtMs: number, area: WalkArea, scale: number, size: number) {
    for (const guest of this.guests.values()) guest.tick(dtMs, area, scale, size)
  }

  private async applyOne(c: Character, area: WalkArea) {
    const existing = this.guests.get(c.id)
    if (!isVisible(c)) {
      if (existing) {
        this.guests.delete(c.id)
        existing.destroy()
      }
      return
    }
    // 대기 중이던 캐릭터의 걷기 시트가 완성되면 같은 자리에서 걷는 캐릭터로 바꾼다
    const replacing = existing?.waiting === true && c.status === 'complete'
    if (existing && !replacing) {
      existing.update(c)
      return
    }
    if (this.loading.has(c.id)) return

    this.loading.add(c.id)
    try {
      const image = await Assets.load<Texture>(imageOf(c))
      const guest = new GuestSprite(c, image, area, existing?.position)
      if (existing) {
        existing.destroy()
      }
      this.guests.set(c.id, guest)
      this.view.addChild(guest.view)
    } catch (e) {
      console.warn('캐릭터 이미지를 불러오지 못했어요', c.id, e)
    } finally {
      this.loading.delete(c.id)
    }
  }
}
