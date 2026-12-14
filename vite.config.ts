import { fileURLToPath, URL } from 'node:url'

import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

function ghPagesRouterBasename(): Plugin {
  return {
    name: 'gh-pages-router-basename',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!id.replace(/\\/g, '/').endsWith('/src/app/router.tsx')) return null
      const replaced = code.replace(
        /\]\)\s*$/,
        '], { basename: import.meta.env.BASE_URL.replace(/\\/$/, "") })',
      )
      return replaced === code ? null : replaced
    },
  }
}

export default defineConfig({
  base: '/Bote-Bayad/',
  plugins: [react(), ghPagesRouterBasename()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
  },
})
