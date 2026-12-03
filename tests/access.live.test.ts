import {createClient} from '@supabase/supabase-js'
import {describe, expect, it} from 'vitest'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const password = process.env.SITEPROOF_TEST_PASSWORD
const cedarB = '30000000-0000-4000-8000-000000000001'
const cedarC = '30000000-0000-4000-8000-000000000002'
const isolated = '30000000-0000-4000-8000-000000000003'

function client() {
  if (!key || !url || new URL(url).origin !== 'https://fwhnqhwssksnuyiwcahq.supabase.co') {
    throw new Error('Live tests require the approved Phase 2 test project')
  }
  return createClient(url, key, {auth: {persistSession: false, autoRefreshToken: false}})
}

async function login(account: string) {
  const supabase = client()
  const {data, error} = await supabase.auth.signInWithPassword({
    email: account + '@siteproof.example', password: password ?? '',
  })
  if (error || !data.user) throw new Error('Synthetic account sign-in failed: ' + account)
  const verified = await supabase.auth.getUser()
  expect(verified.error).toBeNull()
  expect(verified.data.user?.id).toBe(data.user.id)
  return {supabase, userId: data.user.id}
}

describe.skipIf(!password)('approved Supabase database', () => {
  it.each([
    ['worker', [cedarB]], ['supervisor', [cedarB]], ['operations', [cedarB, cedarC]],
    ['admin', [cedarB, cedarC]], ['isolated', [isolated]], ['revoked', []], ['inactive', []],
  ] as const)('returns the exact site scope for %s', async (account, expected) => {
    const {supabase, userId} = await login(account)
    const sites = await supabase.from('sites').select('id').order('id')
    expect(sites.error).toBeNull()
    expect(sites.data?.map(site => site.id)).toEqual(expected)
    const profile = await supabase.from('profiles').select('id').eq('id', userId).maybeSingle()
    expect(profile.error).toBeNull()
    expect(profile.data?.id ?? null).toBe(account === 'inactive' ? null : userId)
  }, 20_000)

  it('denies anonymous access and client grant changes, including for an admin', async () => {
    expect((await client().from('sites').select('id')).error?.code).toBe('42501')
    const [{supabase, userId}, {supabase: admin}] = await Promise.all([login('worker'), login('admin')])
    expect((await supabase.from('profiles').update({role: 'admin'}).eq('id', userId)).error?.code).toBe('42501')
    expect((await supabase.from('site_members').insert({site_id: cedarC, profile_id: userId})).error?.code).toBe('42501')
    expect((await admin.from('site_members').update({active: false}).eq('profile_id', userId)).error?.code).toBe('42501')
    for (const table of ['external_identifiers', 'integration_events']) {
      const result = await admin.schema('siteproof_private').from(table).select('*')
      expect(['PGRST106', '42501']).toContain(result.error?.code)
    }
  }, 30_000)
})
