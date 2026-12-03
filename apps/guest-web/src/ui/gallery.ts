import type { ApiClient, GalleryPhoto } from '@wedding/api'
import { createModal, h } from './dom'
import { icon } from './icons'

const TITLE = '📷 웨딩 갤러리'

/** 이만큼(px) 넘게 옆으로 밀면 넘기기 (손가락 스와이프) */
const SWIPE_MIN = 40

/**
 * 웨딩 갤러리: 관리자가 올린 사진(최대 20장).
 * - 목록: 3열 격자. 누르면 크게 보기
 * - 크게 보기: 어두운 무대 위 사진 + 위쪽 "1 / 20" + 좌우 동그란 화살표 + 아래 작은 사진 줄 (예시 방명록과 같은 구성)
 *   손가락으로 좌우로 밀어도 넘어가고, "목록으로" 로 격자에 돌아간다
 */
export function createGallery(api: ApiClient) {
  const modal = createModal('웨딩 갤러리')
  let photos: GalleryPhoto[] | null = null

  async function open() {
    modal.panel.classList.remove('gallery-viewer')
    modal.show(h('h2', {}, TITLE), h('p', { class: 'muted' }, '불러오는 중...'))
    try {
      photos ??= await api.getGallery()
    } catch {
      modal.show(h('h2', {}, TITLE), h('p', { class: 'muted' }, '사진을 불러오지 못했어요.'))
      return
    }
    // 바로 첫 번째 사진을 크게 보여 준다 (격자는 "목록으로")
    if (photos.length) renderViewer(0)
    else renderGrid()
  }

  function renderGrid() {
    modal.panel.classList.remove('gallery-viewer')
    const list = photos ?? []
    if (list.length === 0) {
      modal.show(h('h2', {}, TITLE), h('p', { class: 'muted' }, '아직 사진이 없어요.'))
      return
    }
    const grid = h('div', { class: 'gallery-grid' })
    list.forEach((photo, i) => {
      const button = h('button', { type: 'button', class: 'gallery-thumb', 'aria-label': `웨딩 사진 ${i + 1} 크게 보기` },
        h('img', { src: photo.url, alt: '', loading: 'lazy' }))
      button.addEventListener('click', () => renderViewer(i))
      grid.append(button)
    })
    modal.show(h('h2', {}, TITLE), grid)
  }

  /**
   * 크게 보기: 사진들을 가로로 나란히 붙인 긴 띠(track)를 무대 안에 두고, 띠 전체를 옆으로 밀어 넘긴다 (예시 방명록과 같은 방식).
   * 띠의 위치만 transform 으로 바꾸고 transition 을 걸어서 브라우저가 부드럽게 미끄러지게 그린다.
   * 손가락으로 끌면 띠가 손가락을 따라오고, 뗄 때 충분히 밀었으면 다음 사진으로, 아니면 제자리로 돌아간다.
   */
  function renderViewer(start: number) {
    const list = photos ?? []
    let index = start

    const track = h('div', { class: 'gallery-track' })
    const slides = list.map((photo, i) => {
      const image = h('img', { class: 'gallery-media', alt: `웨딩 사진 ${i + 1}`, draggable: 'false' })
      // 세로 사진은 무대를 꽉 채우고(cover), 가로 사진은 잘리지 않게 전체를 보인다(contain).
      // 사진마다 자기 칸이 있어서, 화면에 들어오기 전에 받아 두면 크기가 튀지 않는다
      image.addEventListener('load', () => image.classList.toggle('is-landscape', image.naturalWidth > image.naturalHeight))
      const slide = h('div', { class: 'gallery-slide' }, image)
      slide.style.left = `${i * 100}%`
      track.append(slide)
      return { image, url: photo.url }
    })
    /** 지금 사진과 양옆 사진만 받는다 (20장을 한꺼번에 받지 않게) */
    const ensureLoaded = (i: number) => {
      const slide = slides[i]
      if (slide && !slide.image.getAttribute('src')) slide.image.src = slide.url
    }

    const counter = h('div', { class: 'gallery-counter', 'aria-live': 'polite' })
    const prev = h('button', { type: 'button', class: 'gallery-arrow prev', 'aria-label': '이전 사진' }, icon('chevronLeft'))
    const next = h('button', { type: 'button', class: 'gallery-arrow next', 'aria-label': '다음 사진' }, icon('chevronRight'))
    const stage = h('div', { class: 'gallery-stage' }, track, counter, prev, next)

    const strip = h('div', { class: 'gallery-strip' })
    const thumbs = list.map((photo, i) => {
      const thumb = h('button', { type: 'button', class: 'gallery-strip-thumb', 'aria-label': `웨딩 사진 ${i + 1}` },
        h('img', { src: photo.url, alt: '', loading: 'lazy' }))
      thumb.addEventListener('click', () => go(i))
      strip.append(thumb)
      return thumb
    })

    const back = h('button', { type: 'button', class: 'secondary' }, '목록으로')
    back.addEventListener('click', renderGrid)

    /** 띠 위치. offsetPx 는 손가락으로 끄는 중인 거리 */
    const place = (offsetPx = 0) => {
      track.style.transform = `translate3d(calc(${-index * 100}% + ${offsetPx}px), 0, 0)`
    }

    function go(i: number, animate = true) {
      index = Math.max(0, Math.min(list.length - 1, i))
      ;[index - 1, index, index + 1].forEach(ensureLoaded)
      track.classList.toggle('is-animating', animate)
      place()
      counter.textContent = `${index + 1} / ${list.length}`
      prev.hidden = index === 0
      next.hidden = index === list.length - 1
      thumbs.forEach((t, j) => t.classList.toggle('is-active', j === index))
      // 고른 작은 사진이 줄 가운데에 오게 (줄만 가로로 움직인다)
      const active = thumbs[index]
      strip.scrollTo({ left: active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2, behavior: animate ? 'smooth' : 'auto' })
    }
    prev.addEventListener('click', () => go(index - 1))
    next.addEventListener('click', () => go(index + 1))

    // 손가락(마우스) 끌기: 끄는 동안은 transition 을 꺼서 손가락에 바로 붙어 오게 한다
    let downX: number | null = null
    let dragX = 0
    stage.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('.gallery-arrow')) return // 화살표 누르기는 끌기가 아니다
      downX = e.clientX
      dragX = 0
      track.classList.remove('is-animating')
      stage.setPointerCapture(e.pointerId)
    })
    stage.addEventListener('pointermove', (e) => {
      if (downX === null) return
      dragX = e.clientX - downX
      // 처음·마지막 사진에서 바깥으로 끌면 1/3 만 따라오게 (끝이라는 느낌)
      const atEdge = (index === 0 && dragX > 0) || (index === list.length - 1 && dragX < 0)
      place(atEdge ? dragX / 3 : dragX)
    })
    const endDrag = () => {
      if (downX === null) return
      downX = null
      if (Math.abs(dragX) >= SWIPE_MIN) go(index + (dragX < 0 ? 1 : -1))
      else go(index) // 조금만 끌었으면 제자리로 미끄러져 돌아간다
    }
    stage.addEventListener('pointerup', endDrag)
    stage.addEventListener('pointercancel', endDrag)

    modal.panel.classList.add('gallery-viewer')
    modal.show(h('h2', {}, TITLE), stage, strip, back)
    go(start, false) // 처음 열 때는 미끄러지지 않고 바로 그 사진
  }

  return { open }
}
