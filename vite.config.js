import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// API is served from the same origin in production (Node backend serves /api + static).
// In dev, proxy /api and /uploads to the local server.
export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      "/api": "http://localhost:4000",
      "/uploads": "http://localhost:4000",
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
