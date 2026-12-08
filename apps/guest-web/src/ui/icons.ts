/**
 * 선 아이콘 (24x24, 테두리만 그리고 색은 글자색을 따른다 = stroke: currentColor).
 * 이모지는 기기마다 모양이 달라서(아이폰·갤럭시·PC) 예식 안내의 작은 아이콘은 직접 그린 SVG 를 쓴다.
 */
const SVG_NS = 'http://www.w3.org/2000/svg'

type Shape = ['path', string] | ['rect', number, number, number, number, number] | ['circle', number, number, number]

const ICONS = {
  // 겹친 두 장: 복사
  copy: [
    ['rect', 9, 9, 11, 11, 2],
    ['path', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
  ],
  check: [['path', 'M20 6 9 17l-5-5']],
  close: [['path', 'M6 6l12 12M18 6 6 18']],
  chevronLeft: [['path', 'M15 18l-6-6 6-6']],
  chevronRight: [['path', 'M9 18l6-6-6-6']],
  // 돋보기: 방명록 검색
  search: [
    ['circle', 11, 11, 7],
    ['path', 'M20 20l-4-4'],
  ],
  // 위쪽 화살표: 맨 위로
  arrowUp: [['path', 'M12 19V5M5 12l7-7 7 7']],
  // 지하철: 둥근 차체 + 창 + 바퀴 + 선로
  subway: [
    ['rect', 5, 3, 14, 15, 4],
    ['path', 'M5 11h14M8 21l2-3M16 21l-2-3'],
    ['circle', 9, 14.5, 1],
    ['circle', 15, 14.5, 1],
  ],
  // 버스: 네모 차체 + 앞창 + 바퀴 + 다리
  bus: [
    ['rect', 4, 3, 16, 15, 3],
    ['path', 'M4 10h16M7 18v3M17 18v3'],
    ['circle', 8, 14, 1],
    ['circle', 16, 14, 1],
  ],
  // 주차: 네모 안의 P
  parking: [
    ['rect', 3, 3, 18, 18, 4],
    ['path', 'M9 17V7h4a3 3 0 0 1 0 6H9'],
  ],
} satisfies Record<string, Shape[]>

export type IconName = keyof typeof ICONS

/** label 이 있으면 스크린리더가 읽는 그림, 없으면 장식(aria-hidden) */
export function icon(name: IconName, label?: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', ['copy', 'check', 'chevronLeft', 'chevronRight', 'arrowUp'].includes(name) ? '2' : '1.8')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  if (label) {
    svg.setAttribute('role', 'img')
    svg.setAttribute('aria-label', label)
  } else {
    svg.setAttribute('aria-hidden', 'true')
  }
  for (const shape of ICONS[name] as Shape[]) {
    const el = document.createElementNS(SVG_NS, shape[0])
    if (shape[0] === 'path') el.setAttribute('d', shape[1])
    if (shape[0] === 'rect') {
      const [, x, y, w, h, r] = shape
      Object.entries({ x, y, width: w, height: h, rx: r }).forEach(([k, v]) => el.setAttribute(k, String(v)))
    }
    if (shape[0] === 'circle') {
      const [, cx, cy, r] = shape
      Object.entries({ cx, cy, r }).forEach(([k, v]) => el.setAttribute(k, String(v)))
    }
    svg.append(el)
  }
  return svg
}
