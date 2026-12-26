import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import { uiStrings } from './scripts/uiStrings'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  main: {
    build: { sourcemap: false },
  },
  preload: {
    build: {
      sourcemap: false,
      rollupOptions: { output: { format: 'cjs', entryFileNames: '[name].js' } },
    },
  },
  renderer: {
    resolve: { alias: { '@': resolve(__dirname, 'src/renderer/src') } },
    plugins: [{
      name: 'kalki-ui-text',
      enforce: 'pre',
      transform(code, id) {
        if (id.includes('/src/renderer/src/') && id.endsWith('.tsx')) return uiStrings(code, id)
      },
    }, react(), tailwindcss()],
    build: {
      sourcemap: false,
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          overlay: resolve(__dirname, 'src/renderer/overlay.html'),
        },
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('lucide-react')) return 'vendor-icons'
              if (id.includes('react') || id.includes('scheduler') || id.includes('zustand')) return 'vendor-react'
            }
            return undefined
          },
        },
      },
    },
  },
})
