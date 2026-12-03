/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

const backend = process.env.MOMENTUM_BACKEND_URL ?? "http://localhost:8096";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          data: ["@tanstack/react-query", "zustand", "zod", "react-hook-form", "@hookform/resolvers"],
          ui: [
            "@radix-ui/react-dialog",
            "@radix-ui/react-alert-dialog",
            "@radix-ui/react-dropdown-menu",
            "@radix-ui/react-switch",
            "@radix-ui/react-tabs",
            "framer-motion",
            "sonner",
          ],
          charts: ["recharts"],
        },
      },
    },
  },
  server: {
    port: 5181,
    strictPort: true,
    // Same-origin proxy: the HttpOnly refresh cookie (SameSite=Strict, path /api/v1/auth) just works in dev.
    proxy: {
      "/api": { target: backend, changeOrigin: true },
    },
  },
  preview: {
    port: 5181,
    proxy: {
      "/api": { target: backend, changeOrigin: true },
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    css: false,
  },
});
