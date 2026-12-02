import type { ApiClient, GalleryPhoto } from '@wedding/api'
import { createModal, h } from './dom'

/** 웨딩 갤러리: 관리자가 올린 사진(최대 20장)을 격자로 보여 주고, 누르면 크게 넘겨 본다 */
export function createGallery(api: ApiClient) {
  const modal = createModal('웨딩 갤러리')
  let photos: GalleryPhoto[] | null = null

  async function open() {
    modal.show(h('h2', {}, '🖼️ 웨딩 갤러리'), h('p', { class: 'muted' }, '불러오는 중...'))
    try {
      photos ??= await api.getGallery()
    } catch {
      modal.show(h('h2', {}, '🖼️ 웨딩 갤러리'), h('p', { class: 'muted' }, '사진을 불러오지 못했어요.'))
      return
    }
    renderGrid()
  }

  function renderGrid() {
    const list = photos ?? []
    if (list.length === 0) {
      modal.show(h('h2', {}, '🖼️ 웨딩 갤러리'), h('p', { class: 'muted' }, '아직 사진이 없어요.'))
      return
    }
    const grid = h('div', { class: 'gallery-grid' })
    list.forEach((photo, i) => {
      const button = h('button', { type: 'button', class: 'gallery-thumb' }, h('img', { src: photo.url, alt: `웨딩 사진 ${i + 1}`, loading: 'lazy' }))
      button.addEventListener('click', () => renderPhoto(i))
      grid.append(button)
    })
    modal.show(h('h2', {}, '🖼️ 웨딩 갤러리'), grid)
  }

  function renderPhoto(index: number) {
    const list = photos ?? []
    const prev = h('button', { type: 'button', class: 'gallery-nav', 'aria-label': '이전 사진', disabled: index === 0 }, '‹')
    const next = h('button', { type: 'button', class: 'gallery-nav', 'aria-label': '다음 사진', disabled: index === list.length - 1 }, '›')
    const back = h('button', { type: 'button', class: 'secondary' }, '목록으로')
    prev.addEventListener('click', () => renderPhoto(index - 1))
    next.addEventListener('click', () => renderPhoto(index + 1))
    back.addEventListener('click', renderGrid)
    modal.show(
      h('p', { class: 'muted' }, `${index + 1} / ${list.length}`),
      h('div', { class: 'gallery-view' }, prev, h('img', { src: list[index].url, alt: `웨딩 사진 ${index + 1}` }), next),
      back,
    )
  }

  return { open }
}
