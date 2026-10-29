import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// In development, /v1 and /mock are proxied to the API so the browser sees one origin
// (no CORS needed). Point VITE_PROXY_TARGET at the real gateway or at mock/mock_server.py.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_PROXY_TARGET || 'http://127.0.0.1:8000'
  const proxy = { target, changeOrigin: true, timeout: 900_000, proxyTimeout: 900_000 }
  return {
    plugins: [react()],
    server: { port: 5173, proxy: { '/v1': proxy, '/mock': proxy } },
    worker: { format: 'es' },
  }
})
