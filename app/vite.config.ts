import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  plugins: [preact()],
  define: { __APP_VERSION__: JSON.stringify(process.env.APP_VERSION || pkg.version + '-dev') },
  clearScreen: false,
  server: { port: 5173, strictPort: true, host: true, proxy: { '/api': 'http://localhost:8099', '/images': 'http://localhost:8099', '/app': 'http://localhost:8099' } },
  build: { target: 'es2022', outDir: 'dist' },
});
