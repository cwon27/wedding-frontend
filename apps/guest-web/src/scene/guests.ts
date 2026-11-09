import { Assets, Container, type Texture } from 'pixi.js'
import type { Character } from '@wedding/api'
import { GuestSprite, type WalkArea } from './guest'

const isVisible = (c: Character) => c.status === 'complete' && !c.hidden && c.sprite !== null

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
    if (existing) {
      existing.update(c)
      return
    }
    if (this.loading.has(c.id)) return

    this.loading.add(c.id)
    try {
      const sheet = await Assets.load<Texture>(c.sprite!.url)
      const guest = new GuestSprite(c, sheet, area)
      this.guests.set(c.id, guest)
      this.view.addChild(guest.view)
    } catch (e) {
      console.warn('캐릭터 이미지를 불러오지 못했어요', c.id, e)
    } finally {
      this.loading.delete(c.id)
    }
  }
}
