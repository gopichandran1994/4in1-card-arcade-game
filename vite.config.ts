import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'inject-gamepix-sdk',
      transformIndexHtml() {
        if (mode !== 'gamepix') return [];
        return [
          {
            tag: 'script',
            children: "window.GamePixConfig = { lifecycle: 'manual' };",
            injectTo: 'head-prepend',
          },
          {
            tag: 'script',
            attrs: {
              src: 'https://integration.gamepix.com/sdk/v3/gamepix.sdk.js',
            },
            injectTo: 'head-prepend',
          },
        ];
      },
    },
  ],
  base: './',
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
  },
}));
