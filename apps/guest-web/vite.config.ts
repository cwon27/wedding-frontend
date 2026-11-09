import { defineConfig } from 'vite'

// 개발 중에는 /api, /files 요청을 백엔드(8080)로 넘긴다.
// 같은 주소로 요청하게 되어 기기 ID 쿠키가 문제없이 오간다.
export default defineConfig({
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
      '/files': 'http://localhost:8080',
    },
  },
})
