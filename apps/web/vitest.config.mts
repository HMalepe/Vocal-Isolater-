import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // Inline empty PostCSS config: Tailwind v4's string-form plugin in postcss.config.mjs
  // is Next-only and breaks Vite 5's PostCSS loader.
  css: { postcss: { plugins: [] } },
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: {
    environment: "node",
    include: ["**/*.test.{ts,tsx}"],
    exclude: ["node_modules", ".next"],
  },
});
