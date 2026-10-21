import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig({
  // Worktrees share node_modules through a symlink; each server keeps its own pre-bundle cache,
  // or two servers rewrite the same .vite/deps and the browser gets a mix of chunks (3D crashed).
  cacheDir: process.env.RF_PORT ? `node_modules/.vite-${process.env.RF_PORT}` : undefined,
  server: {
    host: "::",
    // 5002 is this project's port (CLAUDE.md port schema). An agent building in its own worktree
    // runs beside it: `RF_PORT=5102 npm run dev` + `E2E_BASE_URL=http://localhost:5102`.
    port: Number(process.env.RF_PORT) || 5002,
    strictPort: true,
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  base: "/",
  // Implicit process.env -> import.meta.env inlining proved flaky in CI for
  // VITE_TEAM_V2_MASKING (secrets-sourced vars inlined, this literal did not),
  // leaving masking silently OFF in prod. Bake it deterministically here.
  define: {
    "import.meta.env.VITE_TEAM_V2_MASKING": JSON.stringify(
      process.env.VITE_TEAM_V2_MASKING ?? "",
    ),
  },
  build: {
    outDir: "dist",
    assetsDir: "assets",
  },
});
