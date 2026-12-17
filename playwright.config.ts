import { defineConfig, devices } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';

/**
 * Load .env.local into process.env so the auth helper actually sees
 * E2E_USER_EMAIL / E2E_USER_PASSWORD. Without this the credentials sit in the
 * file and every signed-in test silently skips — which is exactly what
 * happened before 2026-08-24.
 *
 * Zero-dependency on purpose (dotenv is not a dependency of this project).
 * Never overwrites a variable already exported in the shell, and .env.local is
 * gitignored so secrets stay out of the repo.
 */
function loadEnvLocal() {
  try {
    for (const raw of readFileSync('.env.local', 'utf8').split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      if (process.env[key] !== undefined) continue;
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  } catch {
    // No .env.local — signed-in tests skip, which is the documented behaviour.
  }
}
loadEnvLocal();

/**
 * The 3D specs (they ask for SwiftShader, WebGL on the CPU) run one at a time in their own project: three of them side
 * by side starve each other and fail on timeouts that are not in the code (1 dec 2026: 10 of 35 red in parallel).
 * A spec is 3D when it sets the swiftshader launch flag, so a new one joins by itself.
 */
const THREE_D_SPECS = readdirSync('./e2e')
  .filter((f) => f.endsWith('.spec.ts') && readFileSync(`./e2e/${f}`, 'utf8').includes('swiftshader'));

/** The app under test: 5002 by default, another port for a worktree running beside it. */
const BASE_URL = process.env.E2E_BASE_URL ?? 'http://localhost:5002';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: BASE_URL,
    // The room panel's groups (Från fotona, Golvet, Taket, Rummet) fold and start closed (Carl 17 dec). The specs that
    // test a row inside them start with them open; e2e/planner-room-groups-fold.spec.ts tests the closed start.
    storageState: {
      cookies: [],
      origins: [{ origin: new URL(BASE_URL).origin, localStorage: [{ name: 'rf-room-groups', value: '["photos","floor","ceiling","room"]' }] }],
    },
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: THREE_D_SPECS,
    },
    {
      name: 'chromium-3d',
      use: { ...devices['Desktop Chrome'] },
      testMatch: THREE_D_SPECS,
      workers: 1,
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: BASE_URL,
    reuseExistingServer: true,
  },
});
