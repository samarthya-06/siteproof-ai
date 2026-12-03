import createNextIntlPlugin from 'next-intl/plugin'

export default createNextIntlPlugin()({
  agentRules: false,
  devIndicators: false,
  experimental: {agentUpgrade: false},
  outputFileTracingRoot: process.cwd(),
  turbopack: {root: process.cwd()},
})
