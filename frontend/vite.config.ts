import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const apiPort = process.env.ACCOUNTABLE_API_PORT ?? "8000";

// The end-to-end tests run their own dev server in "e2e" mode, next to `npm run dev`. Its own
// dependency cache keeps the two from overwriting each other, and Vite's one-server-per-project
// lock only counts servers in the same mode.
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  cacheDir: mode === "e2e" ? "node_modules/.vite-e2e" : "node_modules/.vite",
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: { "/api": `http://127.0.0.1:${apiPort}` },
    // Load the app's modules up front so the dev server doesn't reload the page mid-test.
    warmup: { clientFiles: ["./src/main.tsx"] },
  },
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react-router",
      "@tanstack/react-query",
      "@tanstack/react-table",
      "recharts",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
      "@dnd-kit/utilities",
      "cmdk",
      "react-hook-form",
      "@hookform/resolvers/zod",
      "zod",
      "sonner",
      "date-fns",
      "lucide-react",
      "@radix-ui/react-dialog",
      "@radix-ui/react-alert-dialog",
      "@radix-ui/react-popover",
      "@radix-ui/react-checkbox",
      "@radix-ui/react-tooltip",
      "@radix-ui/react-select",
      "@radix-ui/react-label",
      "@radix-ui/react-slot",
      "@radix-ui/react-dropdown-menu",
      "@supabase/auth-js",
      "class-variance-authority",
      "clsx",
      "tailwind-merge",
    ],
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    // A time zone west of UTC, so a date that slips by a day shows up in the tests.
    env: { TZ: "America/Los_Angeles" },
    // No CSS is processed, but a ?raw import still gets the file's text: the token test reads the
    // colors from index.css. Vitest would otherwise hand back an empty string.
    css: { include: [/\.css\?raw$/] },
    // One worker per logical core overloads the CPU: on an 8-core laptop, tests that take 0.7s
    // alone took over 5s and timed out. Half as many workers finish sooner, with no timeouts.
    maxWorkers: "50%",
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**"],
      reporter: [["text", { skipFull: true }]],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
}));
