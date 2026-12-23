/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// Q1: base './' + HashRouter → một bản build chạy được cả trên GitHub Pages
// (https://duongkhang3666.github.io/Learn_Japanese_Language/) lẫn trong APK sau này.
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Bản mới tải xong thì chờ, src/lib/offline.ts chọn lúc thay để không cắt ngang bài đang làm.
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'icon.svg'],
      manifest: {
        name: 'Nihongo',
        short_name: 'Nihongo',
        description: 'App học tiếng Nhật cá nhân: từ bảng chữ cái tới JLPT N1, chạy offline.',
        lang: 'vi',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#f1f6f1',
        theme_color: '#f1f6f1',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        clientsClaim: true, // lần mở đầu tiên cũng dùng được ngay khi tải xong
        // Lưu sẵn cả public/data để dùng offline. Từ điển phần từ ít gặp (nặng) chỉ lưu sau lần tra đầu tiên.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json,woff2}'],
        globIgnores: ['data/dict-ext-2.json'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: /\/data\/dict-ext-2\.json$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'dict-ext' },
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',
  },
});

