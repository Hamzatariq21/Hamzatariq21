import { defineConfig } from '@playwright/test';
// Needs a filled database in DATABASE_URL. Run after "npm run build".
export default defineConfig({
  testDir: 'tests/e2e', timeout: 20_000, workers: 2, use: { baseURL: 'http://localhost:3100' },
  webServer: { command: 'npx next start -p 3100', port: 3100, env: { APP_PASSWORD: 'test-password', CRON_SECRET: 'test-secret' } },
});
