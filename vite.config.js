import { defineConfig } from 'vite';

/* index.html carries an import map and ./public/ paths so that it also runs without a build. The built page
   needs neither: three.js is bundled, and public/ is copied to the top of dist/. */
const forTheBuild = {
  name: 'static-page-to-build',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace(/\s*<!-- Lets the browser run[^>]*-->\s*<script type="importmap">[\s\S]*?<\/script>/, '').replaceAll('./public/', './'),
  },
};

export default defineConfig({
  base: './', // relative, so dist/ works from any folder, Codeberg Pages included
  plugins: [forTheBuild],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
