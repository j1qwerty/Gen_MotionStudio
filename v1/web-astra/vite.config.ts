import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
const target = "http://127.0.0.1:8896";
const common = {
  host: "127.0.0.1",
  strictPort: true,
  proxy: {
    "/api": target,
    "/media": target,
    "/art": target,
    "/preview/": target,
  },
};
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: { input: { main: "index.html", preview: "preview.html" } },
  },
  server: { ...common, port: 5196 },
  preview: { ...common, port: 4196 },
});
