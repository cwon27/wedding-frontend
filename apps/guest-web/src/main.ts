import './style.css'

/**
 * 시작점. VITE_COMING_SOON=true 면 "곧 열려요" 페이지, 아니면 실제 방명록을 띄운다.
 * 청첩장 QR 은 지금부터 이 주소를 가리키고, 방명록이 준비되면 Vercel 환경변수만 바꿔 다시 배포한다.
 *
 * 동적 import 라서 "곧 열려요" 모드에서는 PixiJS 같은 무거운 코드를 내려받지 않는다.
 */
if (import.meta.env.VITE_COMING_SOON === 'true') {
  import('./comingSoon').then((m) => m.showComingSoon())
} else {
  import('./app').then((m) => m.startApp())
}
