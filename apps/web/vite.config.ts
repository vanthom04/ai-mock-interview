import { defineConfig } from "vite"
import react, { reactCompilerPreset } from "@vitejs/plugin-react"

import babel from "@rolldown/plugin-babel"
import tailwindcss from "@tailwindcss/vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), babel({ presets: [reactCompilerPreset()] })],
  resolve: {
    alias: [{ find: "@", replacement: "/src" }]
  },
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3000"
    }
  },
  preview: {
    port: 5173
  }
})
