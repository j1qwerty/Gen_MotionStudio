import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const API_TARGET = "http://127.0.0.1:8877";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 5175,
    strictPort: false,
    proxy: {
      "/api": API_TARGET,
      "/media": API_TARGET,
      "/art": API_TARGET,
      "/preview": API_TARGET,
    },
  },
  preview: {
    host: "127.0.0.1",
    port: 4175,
    strictPort: true,
    proxy: {
      "/api": API_TARGET,
      "/media": API_TARGET,
      "/art": API_TARGET,
      "/preview": API_TARGET,
    },
  },
});
