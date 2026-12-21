import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import {defineConfig, type Plugin} from 'vite';

/** Y8 serves uploaded games from a portal-managed path, not necessarily the domain root.
 * Keep every bundled entry and public asset path relative in the Y8 build only.
 */
function y8RelativePublicPaths(): Plugin {
  return {
    name: 'y8-relative-public-paths',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(distDir)) return;
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
          const file = path.join(dir, entry.name);
          if (entry.isDirectory()) { walk(file); continue; }
          if (!/\.(html|js|css|json|webmanifest|svg)$/i.test(entry.name)) continue;
          let content = fs.readFileSync(file, 'utf8');
          // Runtime asset strings are authored as /assets/... throughout the app.
          // Rewrite only known static public folders; leave API/socket URLs untouched.
          content = content.replace(/(^|[\"'`(=,:;\s])\/(assets|fonts)\//g, '$1./$2/');
          content = content.replace(/(^|[\"'`(=,:;\s])\/(icon-[^\"'`\s]*|apple-touch-icon\.png|manifest\.json)\b/g, '$1./$2');
          fs.writeFileSync(file, content);
        }
      };
      walk(distDir);
    },
  };
}

export default defineConfig(({mode}) => {
  const isY8 = mode === 'y8';
  return {
    base: isY8 ? './' : '/',
    plugins: [react(), tailwindcss(), ...(isY8 ? [y8RelativePublicPaths()] : [])],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
