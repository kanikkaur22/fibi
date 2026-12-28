import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { liveClone } from './server/liveClone.ts'

export default defineConfig({
  base: './', // lets the built site live at any web address, including a subfolder
  plugins: [react(), liveClone()],
  server: {
    port: 5199,
    // Pages on this computer, plus the iPhone app in the simulator. No other website.
    cors: { origin: [/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/, 'capacitor://localhost'] },
  },
})
