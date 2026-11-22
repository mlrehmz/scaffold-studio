import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The UI talks to the Bun server (default port 3001) through /api.
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:3001" } },
});
