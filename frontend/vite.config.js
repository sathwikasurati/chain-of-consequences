import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true, // lets teammates open http://<this-laptop-ip>:5173 on the same Wi-Fi
    port: 5173,
    proxy: { "/api": "http://localhost:4000" }, // frontend calls /api/... -> backend
  },
});
