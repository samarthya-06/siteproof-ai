import {defineConfig, devices} from '@playwright/test'
import {manualWorkflowPassword} from './tests/support/manual-target'

// Rebuild live workflow runs so a stale bundle cannot send requests to another project.
const workflowEnabled = Boolean(manualWorkflowPassword(process.env))

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: {baseURL: 'http://127.0.0.1:3100', trace: 'retain-on-failure'},
  projects: [{name: 'chromium', use: {...devices['Desktop Chrome']}}],
  webServer: {
    command: (workflowEnabled ? 'npm run build && ' : '') + 'npm run start -- --hostname 127.0.0.1 --port 3100',
    url: 'http://127.0.0.1:3100/en-IN',
    reuseExistingServer: false,
    env: {SITEPROOF_AI_PROVIDER: 'mock'},
  },
})
