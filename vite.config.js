import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: process.env.GITHUB_PAGES ? '/erzberg/' : './',
  optimizeDeps: {
    include: ['three'],
  },
  // Module workers, as the dev server already runs them. A classic worker
  // inlines every dynamic import, so proj4 would ship inside the geometry
  // worker for every visitor instead of loading for the rasters that need it.
  // The worker is a build of its own, so it cannot share the main build's
  // proj4 chunk: dist holds two 137 kB `lib-*.js` copies of the EPSG table.
  // Both load only for a projected raster. Projecting every vector on the
  // main thread to save the second copy is not worth it.
  worker: {
    format: 'es',
  },
  build: {
    /*
     * The entry chunk is ~1.4 MB, and it is not going to get much smaller.
     *
     * Measured from a sourcemap build rather than assumed: of 3 493 kB of source
     * reaching the bundle, three is 2 058 kB (59%) and React's runtime — dom,
     * reconciler and fiber — is another 12%. Both are needed on first paint,
     * because the app *is* a canvas.
     *
     * three cannot be trimmed from here either. Since 0.16x it ships as two
     * prebuilt files, `three.core.js` and `three.module.js`, and its exports map
     * offers only `"."` — the 725 modules under `src/` are unreachable. Being one
     * enormous module, it barely tree-shakes: `AnimationMixer`, `AudioListener`,
     * `PositionalAudio` and `CubeCamera` are all in the output, and nothing here
     * uses any of them.
     *
     * So the ceiling on splitting app code is about 4% of the bundle. The two
     * exporters are split because they are pure opt-in paths behind an existing
     * async boundary and cost nothing to defer; the flock and the audio pipeline
     * are deliberately left eager, because a Suspense boundary inside the canvas
     * and a ref through `React.lazy` is real risk in the most timing-sensitive
     * code here, and it would buy two or three percent.
     *
     * The limit is raised to say "this is expected", not to silence a problem.
     *
     * What can be done is caching. The libraries go into chunks of their own:
     * they change when a dependency is bumped, and the app changes with every
     * deploy. Split out, a returning visitor keeps three and React from the
     * last visit and downloads only the app: 0.6 MB of the 1.8 MB.
     */
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          // three and its React renderer as one chunk: the bundler merges them
          // anyway, since fiber and drei reach into three everywhere.
          if (/node_modules\/(three|three-stdlib|@react-three)\//.test(id)) return 'three'
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
          return undefined
        },
      },
    },
  },
})
