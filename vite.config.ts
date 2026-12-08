/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import { configDefaults } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { liveLayoutPlugin } from './vite-plugins/liveLayout'
import { forgeWritePlugin } from './vite-plugins/forgeWrite'
import { buildStamp } from './vite-plugins/buildStamp'
import { fileURLToPath, URL } from 'node:url'
import { readFileSync } from 'node:fs'

// R5: precache size limit lives in build-budget.json (read by scripts/buildBudget.mjs too).
const budget = JSON.parse(readFileSync(new URL('./build-budget.json', import.meta.url), 'utf8')) as {
  maximumFileSizeToCacheInBytes: number
}

export default defineConfig(({ mode }) => ({
  // A4: build id in the corner (src/alpha/alphaInfo.ts).
  define: { __BUILD_STAMP__: JSON.stringify(buildStamp()) },
  plugins: [
    vue(),
    liveLayoutPlugin(), // dev server only: ?live=layout rebuilds the station on edits (src/liveLayout.ts)
    forgeWritePlugin(), // dev server only: the forge bench writes defs and shots (src/forge/api.ts)
    mode !== 'electron' &&
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico'],
        workbox: { maximumFileSizeToCacheInBytes: budget.maximumFileSizeToCacheInBytes },
        manifest: {
          name: 'Own Opus',
          short_name: 'Own Opus',
          description: 'A copy of Mozart wakes on an orbital station. Alpha test build.',
          theme_color: '#09090b',
          background_color: '#09090b',
          display: 'standalone',
          icons: [
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          ],
        },
      }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // Other sessions' worktrees live under .claude/; without this a plain `vitest run` collects their copies.
  test: { exclude: [...configDefaults.exclude, '.claude/**'] },
}))
