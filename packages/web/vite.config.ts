import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { TanStackRouterVite } from "@tanstack/router-plugin/vite"
import { VitePWA } from "vite-plugin-pwa"
import sqlocal from "sqlocal/vite"

export default defineConfig({
  plugins: [
    sqlocal(),
    TanStackRouterVite(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        globPatterns: ["**/*.{js,css,html,wasm}"],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5MB for wasm
      },
      manifest: false, // use public/manifest.json
    }),
  ],
  resolve: {
    alias: {
      "@": "/src",
    },
  },
  worker: {
    format: "es",
  },
  server: {
    headers: {
      // Override sqlocal's COOP header to allow Google OAuth popups
      // SharedArrayBuffer still works with same-origin-allow-popups + require-corp COEP
      "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    },
  },
})
