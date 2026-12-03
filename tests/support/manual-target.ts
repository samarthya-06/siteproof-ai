export function manualWorkflowPassword(env: Record<string, string | undefined>) {
  const hosted = env.SITEPROOF_PHASE3_HOSTED === '1'
  const password = hosted ? env.SITEPROOF_TEST_PASSWORD : env.SITEPROOF_PHASE3_LOCAL_PASSWORD
  if (!password && !hosted) return undefined
  if (!password) throw new Error('Hosted workflow opt-in requires the synthetic test password')

  let url: URL
  try {
    url = new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? '')
  } catch {
    throw new Error('Set a valid Supabase URL for workflow testing')
  }
  const valid = hosted
    ? url.href === 'https://fwhnqhwssksnuyiwcahq.supabase.co/'
    : ['http:', 'https:'].includes(url.protocol) && ['localhost', '127.0.0.1'].includes(url.hostname)
      && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash
  if (!valid) throw new Error(hosted ? 'Hosted workflow requires the approved SiteProof project' : 'Local workflow requires a loopback Supabase URL')
  return password
}
