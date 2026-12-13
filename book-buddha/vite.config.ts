import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // "@/..." = web/src/... (shadcn's import style; the same mapping is in both tsconfig files).
  resolve: { alias: { "@": fileURLToPath(new URL("./web/src", import.meta.url)) } },
  root: "web",
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.BOOK_BUDDHA_API_URL ?? "http://127.0.0.1:3000",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
  build: {
    outDir: "../dist/web",
    emptyOutDir: true,
  },
});
