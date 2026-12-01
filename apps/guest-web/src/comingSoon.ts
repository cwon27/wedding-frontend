import topUrl from './assets/backgrounds/bg_top.webp'
import repeatUrl from './assets/backgrounds/bg_repeat.webp'

/** bg_top.webp 의 원본 크기 (가로 대비 세로 비율로 꽃길 타일이 시작할 위치를 계산한다) */
const TOP_WIDTH = 1024
const TOP_HEIGHT = 772

/** 방명록이 열리기 전, 청첩장 QR 로 들어온 하객에게 보여 주는 안내 페이지 */
export function showComingSoon() {
  const root = document.querySelector<HTMLDivElement>('#app')!
  root.classList.add('coming-soon')
  root.style.setProperty('--coming-soon-top', `url(${topUrl})`)
  root.style.setProperty('--coming-soon-repeat', `url(${repeatUrl})`)

  // 상단 그림은 화면 폭에 맞춰 늘어나므로, 그 높이(= 꽃길 타일 시작 위치)도 폭에 따라 바뀐다
  const layout = () => {
    const topHeight = (root.clientWidth * TOP_HEIGHT) / TOP_WIDTH
    root.style.setProperty('--coming-soon-top-height', `${Math.round(topHeight)}px`)
  }
  layout()
  window.addEventListener('resize', layout)

  root.innerHTML = `
    <main class="coming-soon__card">
      <p class="coming-soon__date">2027. 4. 10. 토요일 오전 11시</p>
      <h1 class="coming-soon__names">문형준 <span aria-label="그리고">♥</span> 김채송</h1>
      <p class="coming-soon__title">픽셀 방명록이 곧 열려요</p>
      <p class="coming-soon__desc">
        결혼식이 가까워지면 이곳에서 나를 닮은 픽셀 캐릭터를 만들어
        두 사람에게 축하 메시지를 남길 수 있어요.
      </p>
    </main>
  `
}
