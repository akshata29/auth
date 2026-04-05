import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The React app is served at /portal/ (proxied by Caddy from the abc-portal container).
// HMR WebSocket connects directly to port 5173 on the Docker host, bypassing Caddy.
export default defineConfig({
  plugins: [react()],
  base: '/portal/',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    hmr: {
      host: 'abc.authstack.local',
      port: 5173,
      protocol: 'ws',
    },
    allowedHosts: ['abc.authstack.local', 'localhost', '127.0.0.1'],
  },
})
