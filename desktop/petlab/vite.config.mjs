import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: __dirname,
  resolve: { alias: { '@': resolve(__dirname, '../src/renderer/src') } },
  plugins: [react()],
  server: { port: 10060, strictPort: true, fs: { allow: [resolve(__dirname, '..')] } },
})
