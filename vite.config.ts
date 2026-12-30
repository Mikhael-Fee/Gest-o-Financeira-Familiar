import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // A CSP só aceita fontes do próprio site: nada de fonte embutida no CSS.
  build: { assetsInlineLimit: 0 },
  plugins: [react()],
  test: { environment: "node" },
} as never);
