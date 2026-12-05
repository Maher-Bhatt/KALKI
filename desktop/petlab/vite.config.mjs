import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  root: __dirname,
  resolve: { alias: { '@': resolve(__dirname, '../src/renderer/src') } },
  plugins: [react(), tailwindcss()],
  build: { target: 'esnext' },
  optimizeDeps: { esbuildOptions: { target: 'esnext' } },
  server: { port: 10060, strictPort: true, fs: { allow: [resolve(__dirname, '..')] } },
})
