/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Cloudflare quick tunnels (`npx cloudflared tunnel --url http://localhost:1420`) serve the app
// from a random *.trycloudflare.com address; Vite refuses unknown hosts unless they are listed here.
const tunnelHosts = ['.trycloudflare.com']
// Set by `tauri dev` when the app runs on a phone, so the device can reach the dev server.
const host = process.env.TAURI_DEV_HOST

export default defineConfig({
  plugins: [react()],
  // Tauri's own messages stay visible in the terminal.
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
    allowedHosts: tunnelHosts,
    // Rust changes are rebuilt by Tauri, not Vite.
    watch: { ignored: ['**/src-tauri/**'] },
  },
  preview: { port: 1420, allowedHosts: tunnelHosts },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: {
    // The app's webviews: WebView2 (Chromium) on Windows, WebKit on macOS and Linux.
    target: process.env.TAURI_ENV_PLATFORM === 'windows' ? 'chrome111' : 'safari15',
    minify: process.env.TAURI_ENV_DEBUG ? false : 'oxc',
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
    chunkSizeWarningLimit: 800,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
