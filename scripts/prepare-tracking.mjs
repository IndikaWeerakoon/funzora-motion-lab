import { build } from 'esbuild'
import { cp, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const at = (path) => new URL(path, root)

await Promise.all([
  cp(at('node_modules/@mediapipe/tasks-vision/wasm/'), at('public/wasm/'), { recursive: true }),
  mkdir(at('public/workers/'), { recursive: true }).then(() => build({
    absWorkingDir: fileURLToPath(root),
    entryPoints: {
      pose: 'src/workers/pose.worker.ts',
      face: 'src/workers/face.worker.ts',
    },
    outdir: 'public/workers',
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    minify: true,
    legalComments: 'linked',
  })),
])
