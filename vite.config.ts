import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Cloudflare quick tunnels (`npx cloudflared tunnel --url http://localhost:5173`) serve the app
// from a random *.trycloudflare.com address; Vite refuses unknown hosts unless they are listed here.
const tunnelHosts = ['.trycloudflare.com']

export default defineConfig({
  plugins: [react()],
  server: { allowedHosts: tunnelHosts },
  preview: { allowedHosts: tunnelHosts },
})
