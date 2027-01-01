import { defineConfig } from 'vite';

/* Builds the player for exported files: one plain script for any page that has loaded three.js r128.
   It lands in public/, so the playground can put it inside an export. */
export default defineConfig({
  publicDir: false,
  define: { 'import.meta.url': 'document.baseURI' }, // a plain script has no address of its own; its one picture is inlined
  build: {
    target: 'es2020',
    outDir: 'public/runtime',
    emptyOutDir: false,
    lib: { entry: 'src/scripts/modules/runtime.js', name: 'ShaderPlayground', formats: ['iife'], fileName: () => 'shader-playground.js' },
    rollupOptions: { external: (id) => id === 'three' || id.endsWith('build/three.module.js'), output: { globals: () => 'THREE' } },
  },
});
