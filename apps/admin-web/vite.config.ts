import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 개발 중에는 /api, /files 를 백엔드(8080)로 넘긴다 (하객 화면과 같은 방식)
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
      '/files': 'http://localhost:8080',
    },
  },
})
