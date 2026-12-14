import { build } from 'esbuild';
import pkg from './package.json' with { type: 'json' };

// runtime dependencies stay in node_modules; the engine and bot (devDependencies shipping TypeScript source) are bundled.
// The bots think in a worker thread, which loads its own bundle next to index.js.
const external = Object.keys(pkg.dependencies);

await build({
  entryPoints: { index: 'src/index.ts', botWorker: 'src/game/botWorker.ts' },
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  sourcemap: true,
  external,
  logLevel: 'info',
});
