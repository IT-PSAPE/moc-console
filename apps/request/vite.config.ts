import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tailscaleDevServer } from '../../scripts/vite-tailscale'
import { createApiProxy } from '../../scripts/vite-api-proxy'
import { namedBreakpointOrder } from '../../scripts/named-breakpoint-order'
import { serviceWorker } from '../../scripts/vite-service-worker'

const aliasEntries = [
  {
    find: '@moc/sdk',
    replacement: fileURLToPath(new URL('../../packages/sdk/src', import.meta.url)),
  },
  {
    find: '@moc/notifications',
    replacement: fileURLToPath(new URL('../../packages/notifications/src', import.meta.url)),
  },
  {
    find: '@moc/ui/styles.css',
    replacement: fileURLToPath(new URL('../../packages/ui/src/index.css', import.meta.url)),
  },
  {
    find: '@moc/ui',
    replacement: fileURLToPath(new URL('../../packages/ui/src', import.meta.url)),
  },
  {
    find: '@',
    replacement: fileURLToPath(new URL('./src', import.meta.url)),
  },
]

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), '')

  return {
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      tailwindcss(),
      tailscaleDevServer(5176),
      serviceWorker(fileURLToPath(new URL('./service-worker.js', import.meta.url))),
    ],
    css: { postcss: { plugins: [namedBreakpointOrder()] } },
    resolve: {
      alias: aliasEntries,
      dedupe: ['react', 'react-dom'],
    },
    server: {
      proxy: createApiProxy(environment),
    },
  }
})
