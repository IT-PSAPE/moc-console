import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { tailscaleDevServer } from '../../scripts/vite-tailscale'
import { createApiProxy } from '../../scripts/vite-api-proxy'
import { namedBreakpointOrder } from '../../scripts/named-breakpoint-order'

const aliasEntries = [
  {
    find: '@moc/sdk',
    replacement: fileURLToPath(new URL('../../packages/sdk/src', import.meta.url)),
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
    find: '@moc/notifications',
    replacement: fileURLToPath(new URL('../../packages/notifications/src', import.meta.url)),
  },
  {
    find: '@moc/types',
    replacement: fileURLToPath(new URL('../../packages/types/src', import.meta.url)),
  },
  {
    find: '@moc/utils',
    replacement: fileURLToPath(new URL('../../packages/utils/src', import.meta.url)),
  },
  {
    find: '@features',
    replacement: fileURLToPath(new URL('./src/features', import.meta.url)),
  },
  {
    find: '@hooks',
    replacement: fileURLToPath(new URL('./src/hooks', import.meta.url)),
  },
  {
    find: '@screens',
    replacement: fileURLToPath(new URL('./src/screens', import.meta.url)),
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
      tailscaleDevServer(5173),
    ],
    css: { postcss: { plugins: [namedBreakpointOrder()] } },
    resolve: {
      alias: aliasEntries,
      // @moc/ui is aliased to source, so its Base UI import resolves React
      // from packages/ui/node_modules while the app resolves it from the
      // root — two module instances, and every Base UI hook throws
      // "Invalid hook call". Dedupe pins both to one copy.
      dedupe: ['react', 'react-dom'],
    },
    build: {
      rolldownOptions: {
        output: {
          // Without groups a first visit asks for about 200 small files. Code shared by several
          // screens travels together; the rich text editor stays with the screens that open it.
          codeSplitting: {
            groups: [
              { name: 'initial', tags: ['$initial'], priority: 30 },
              { name: 'app-common', minShareCount: 4, priority: 10, test: (id: string) => !/prosemirror|tiptap|rich-text-editor/.test(id) },
            ],
          },
        },
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      // Forward to the real API handlers instead of Vite's HTML fallback.
      // This also keeps local browser requests on the Console's own origin.
      proxy: createApiProxy(environment),
    },
  }
})
