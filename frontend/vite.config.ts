import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev: Vite serves the UI and proxies /api to the FastAPI backend.
const api = process.env.CHHAT_API ?? "http://127.0.0.1:8081";

export default defineConfig({
  plugins: [react()],
  server: {
    host: process.env.CHHAT_HOST ?? "127.0.0.1",
    port: Number(process.env.CHHAT_PORT ?? 8080),
    strictPort: true,
    allowedHosts: true,   // reachable by LAN IP or a tunnel hostname (dev only)
    proxy: { "/api": { target: api, changeOrigin: false } },
  },
  build: { outDir: "dist", sourcemap: false },
});
