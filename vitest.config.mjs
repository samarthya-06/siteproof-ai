import {configDefaults, defineConfig} from 'vitest/config'

export default defineConfig({
  test: {
    include: ['**/*.test.{ts,tsx,js,jsx,mts,cts,mjs,cjs}'],
    exclude: [
      ...configDefaults.exclude,
      '**/{.next,.vercel,build,coverage,dist,out,playwright-report,test-results}/**',
    ],
  },
})
