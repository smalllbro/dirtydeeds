import { defineConfig, type Plugin } from 'vite';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

function copySqlWasmPlugin(): Plugin {
  const copyTo = (destDir: string) => {
    const src = resolve(__dirname, 'node_modules/sql.js/dist/sql-wasm.wasm');
    if (!existsSync(src)) return;
    mkdirSync(destDir, { recursive: true });
    copyFileSync(src, resolve(destDir, 'sql-wasm.wasm'));
  };

  return {
    name: 'copy-sql-wasm',
    buildStart() {
      copyTo(resolve(__dirname, 'public'));
    },
    closeBundle() {
      copyTo(resolve(__dirname, 'dist'));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [copySqlWasmPlugin()],
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
});
