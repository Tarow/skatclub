import { build } from 'esbuild';
import pkg from './package.json' with { type: 'json' };

// runtime dependencies stay in node_modules; the engine (a devDependency shipping TypeScript source) is bundled
const external = Object.keys(pkg.dependencies);

await build({
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node24',
  sourcemap: true,
  external,
  logLevel: 'info',
});
