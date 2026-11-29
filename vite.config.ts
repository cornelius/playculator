import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig, type Plugin, transformWithEsbuild } from 'vite'

const root = import.meta.dirname

/**
 * Emits sw.js, compiled from src/sw/sw.ts, with the list of files to precache and a
 * cache version derived from it (ADR 004 [offline]). Asset names carry content hashes,
 * so the list can only be known once the bundle is written.
 */
function serviceWorker(): Plugin {
  return {
    name: 'playculator-service-worker',
    apply: 'build',
    async generateBundle(_options, bundle) {
      const publicFiles = (await readdir(resolve(root, 'public'))).filter((f) => !f.startsWith('.'))
      const files = [...Object.keys(bundle), ...publicFiles]
        // Every browser with service workers reads woff2; the .woff fallbacks are not precached.
        .filter((f) => !f.endsWith('.map') && !f.endsWith('.woff'))
        .sort()
      const precache = ['./', ...files]
      const version = createHash('sha256').update(precache.join('\n')).digest('hex').slice(0, 12)
      const source = await readFile(resolve(root, 'src/sw/sw.ts'), 'utf8')
      const { code } = await transformWithEsbuild(source, 'sw.ts', {
        loader: 'ts',
        define: { PRECACHE: JSON.stringify(precache), VERSION: JSON.stringify(version) },
      })
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: code })
    },
  }
}

// Relative URLs, so one build works at the site root and under pr-preview/pr-<n>/ (ADR 003 [deployment]).
export default defineConfig({
  base: './',
  plugins: [serviceWorker()],
  test: {
    environment: 'happy-dom',
  },
})
