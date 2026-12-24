import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { defineConfig, type ProxyOptions } from 'vite'

const api: ProxyOptions = {
  target: `http://localhost:${process.env.API_PORT ?? 3000}`,
  changeOrigin: true,
  // Vite does not stop the API request when the client leaves before the first byte of the response.
  configure: (proxy) =>
    proxy.on('proxyReq', (proxyReq, _req, res) => {
      res.on('close', () => {
        if (!res.writableFinished) proxyReq.destroy()
      })
    }),
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    host: process.env.FRONTEND_HOST ?? '127.0.0.1',
    port: Number(process.env.FRONTEND_PORT ?? 4173),
    strictPort: true,
    allowedHosts: true,
    proxy: { '/v1': api, '/health': api },
  },
})
