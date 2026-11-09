import { useState } from 'react'

// 관리자 화면 메뉴. 페이지가 늘어나면 React Router 로 옮긴다
const MENUS = [
  { id: 'settings', label: '부부 설정', description: '신랑·신부 이름, 예식 일시, 방명록 공개/읽기 전용 전환' },
  { id: 'guestbook', label: '방명록 관리', description: '하객 캐릭터와 메시지 확인, 삭제' },
  { id: 'photos', label: '사진 업로드', description: '웨딩 사진 업로드 (웨딩 갤러리용)' },
] as const

type MenuId = (typeof MENUS)[number]['id']

export default function App() {
  const [current, setCurrent] = useState<MenuId>('settings')
  const menu = MENUS.find((m) => m.id === current)!

  return (
    <div className="layout">
      <nav className="sidebar">
        <h1>Pixel Guestbook</h1>
        {MENUS.map((m) => (
          <button
            key={m.id}
            aria-current={m.id === current ? 'page' : undefined}
            onClick={() => setCurrent(m.id)}
          >
            {m.label}
          </button>
        ))}
      </nav>
      <main>
        <h2>{menu.label}</h2>
        <p>{menu.description}</p>
      </main>
    </div>
  )
}
