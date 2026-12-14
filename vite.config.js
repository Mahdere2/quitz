import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: './',
  plugins: [
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Quitz Studio — Ôn tập & Khảo thí Thông minh",
        short_name: "Quitz",
        description:
          "Không gian ôn tập & khảo thí thông minh: Spaced Repetition, Đề THPT 2026, Reading Split-Screen, Flashcard 3D. Hoạt động offline & đồng bộ Cloud.",
        lang: "vi",
        start_url: "./",
        scope: "./",
        display: "standalone",
        orientation: "portrait",
        background_color: "#07090E",
        theme_color: "#07090E",
        icons: [
          {
            src: "icons/icon-192.png",
            sizes: "192x192",
            type: "image/png"
          },
          {
            src: "icons/icon-512.png",
            sizes: "512x512",
            type: "image/png"
          },
          {
            src: "icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable"
          }
        ]
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
        navigateFallback: "index.html",
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: "CacheFirst",
            options: {
              cacheName: "google-fonts",
              expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 }
            }
          }
        ]
      }
    })
  ],
  build: {
    target: "es2020"
  },
  server: {
    // localhost nằm trong Authorized domains mặc định của Firebase Auth;
    // 127.0.0.1 thì không, khiến đăng nhập Google bị từ chối.
    host: "localhost",
    port: 5173
  }
});
