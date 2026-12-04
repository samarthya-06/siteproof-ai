import {spawnSync} from 'node:child_process'
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {expect, it} from 'vitest'
import {manualWorkflowPassword} from './support/manual-target'

const project = 'fwhnqhwssksnuyiwcahq'
const hostedUrl = 'https://' + project + '.supabase.co'

it('requires opt-in, synthetic credentials and the exact hosted project', () => {
  const env = {NEXT_PUBLIC_SUPABASE_URL: hostedUrl, SITEPROOF_TEST_PASSWORD: 'fixture'}
  expect(manualWorkflowPassword(env)).toBeUndefined()
  const hosted = {...env, SITEPROOF_PHASE3_HOSTED: '1'}
  expect(manualWorkflowPassword(hosted)).toBe('fixture')
  for (const url of ['https://different.supabase.co', hostedUrl + '/other', 'http://127.0.0.1:54321']) {
    expect(() => manualWorkflowPassword({...hosted, NEXT_PUBLIC_SUPABASE_URL: url})).toThrow('approved SiteProof project')
  }
  expect(() => manualWorkflowPassword({...hosted, SITEPROOF_TEST_PASSWORD: ''})).toThrow('synthetic test password')
  expect(manualWorkflowPassword({NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321', SITEPROOF_PHASE3_LOCAL_PASSWORD: 'local'})).toBe('local')
  expect(() => manualWorkflowPassword({...env, SITEPROOF_PHASE3_LOCAL_PASSWORD: 'local'})).toThrow('loopback')
})

it.each([
  ['migrate-phase3', '20261203000200_manual_workflow.sql'],
  ['migrate-phase4', '20261203000300_report_media.sql'],
  ['migrate-phase5', '20261203000400_report_ai.sql'],
  ['migrate-phase6', '20261204000100_dashboard.sql'],
])('pins %s to its SQL file, the approved database and verified TLS', (command, file) => {
  const directory = mkdtempSync(join(tmpdir(), 'siteproof-operator-'))
  try {
    writeFileSync(join(directory, 'psql'),
      '#!/bin/sh\nprintf "%s\\n" "$PGSSLMODE" "$PGSSLROOTCERT" "$PGHOST" "$@"\n', {mode: 0o700})
    const env = {
      PATH: directory,
      NODE_ENV: 'test' as const,
      NEXT_PUBLIC_SUPABASE_URL: hostedUrl,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'fixture',
      SITEPROOF_DATABASE_URL: 'postgresql://postgres:fixture@db.' + project + '.supabase.co/postgres',
      SITEPROOF_DATABASE_CA_FILE: '/test/approved-ca.crt',
    }
    const run = (overrides: Record<string, string | undefined> = {}) =>
      spawnSync(process.execPath, ['scripts/phase2-database.mjs', command], {env: {...env, ...overrides}, encoding: 'utf8'})
    const migration = run()
    expect(migration.status).toBe(0)
    expect(migration.stdout.trim().split('\n')).toEqual([
      'verify-full', '/test/approved-ca.crt', 'db.' + project + '.supabase.co',
      '-X', '-v', 'ON_ERROR_STOP=1', '-f', 'supabase/migrations/' + file,
    ])
    for (const overrides of [
      {NEXT_PUBLIC_SUPABASE_URL: 'https://other.supabase.co'},
      {SITEPROOF_DATABASE_URL: 'postgresql://postgres:fixture@db.other.supabase.co/postgres'},
    ]) {
      const rejected = run(overrides)
      expect(rejected.status).not.toBe(0)
      expect(rejected.stdout).toBe('')
    }
  } finally {
    rmSync(directory, {recursive: true, force: true})
  }
})
