import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import consoleConfig from '../../../apps/console/vite.config'

export default defineConfig(async (environment) => {
    const resolved = typeof consoleConfig === 'function' ? await consoleConfig(environment) : consoleConfig
    return {
        ...resolved,
        root: fileURLToPath(new URL('../../../', import.meta.url)),
        cacheDir: fileURLToPath(new URL('../../../node_modules/.vite-property-controls', import.meta.url)),
        plugins: (resolved.plugins ?? []).filter((plugin) => !plugin || !('name' in plugin) || plugin.name !== 'moc:tailscale-dev-server'),
        server: { host: '127.0.0.1', port: 5196, strictPort: true },
        build: { outDir: fileURLToPath(new URL('../../../output/property-controls-dist', import.meta.url)), emptyOutDir: true, rollupOptions: { input: fileURLToPath(new URL('./index.html', import.meta.url)) } },
    }
})
