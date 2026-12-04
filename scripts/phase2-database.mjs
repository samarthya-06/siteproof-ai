import {spawnSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {existsSync, readFileSync, writeFileSync} from 'node:fs'
import {createClient} from '@supabase/supabase-js'

const ref = 'fwhnqhwssksnuyiwcahq'
const hostname = ref + '.supabase.co'
const {NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  SITEPROOF_DATABASE_URL: databaseUrl, SITEPROOF_SUPABASE_ADMIN_KEY: adminKey} = process.env
const command = process.argv[2]
if (!['migrate', 'migrate-phase3', 'migrate-phase4', 'migrate-phase5', 'migrate-phase6', 'seed'].includes(command)) throw Error('Choose migrate, migrate-phase3, migrate-phase4, migrate-phase5, migrate-phase6 or seed')
if (!url || new URL(url).origin !== 'https://' + hostname || !key || !databaseUrl) {
  throw Error('Provide public configuration and SITEPROOF_DATABASE_URL for the approved SiteProof project')
}
let db
try {
  db = new URL(databaseUrl)
} catch {
  throw Error('Invalid SITEPROOF_DATABASE_URL')
}
let user, databasePassword
try {
  user = decodeURIComponent(db.username)
  databasePassword = decodeURIComponent(db.password)
} catch {
  throw Error('Invalid database credentials encoding')
}
const direct = db.hostname === 'db.' + hostname && user === 'postgres'
const pooler = db.hostname.endsWith('.pooler.supabase.com') && user === 'postgres.' + ref
if (!['postgres:', 'postgresql:'].includes(db.protocol) || (!direct && !pooler) ||
    db.pathname !== '/postgres' || !db.password || (!['', '5432', '6543'].includes(db.port))) {
  throw Error('Database connection does not match the approved SiteProof project')
}

function runSql(file, transactional = false) {
  const flags = ['-X', '-v', 'ON_ERROR_STOP=1']
  if (transactional) flags.push('--single-transaction')
  const result = spawnSync('psql', [...flags, '-f', file], {
    stdio: 'inherit',
    env: {
      PATH: process.env.PATH,
      PGHOST: db.hostname,
      PGPORT: db.port || '5432',
      PGUSER: user,
      PGDATABASE: 'postgres',
      PGPASSWORD: databasePassword,
      PGSSLMODE: 'verify-full',
      PGSSLROOTCERT: process.env.SITEPROOF_DATABASE_CA_FILE || 'system',
      PGCONNECT_TIMEOUT: '10',
    },
  })
  if (result.error || result.status !== 0) throw Error('SiteProof SQL execution failed')
}

if (command === 'migrate') {
  runSql('supabase/migrations/20261203000100_auth_context.sql')
} else if (command === 'migrate-phase3') {
  runSql('supabase/migrations/20261203000200_manual_workflow.sql')
} else if (command === 'migrate-phase4') {
  runSql('supabase/migrations/20261203000300_report_media.sql')
} else if (command === 'migrate-phase5') {
  runSql('supabase/migrations/20261203000400_report_ai.sql')
} else if (command === 'migrate-phase6') {
  runSql('supabase/migrations/20261204000100_dashboard.sql')
} else {
  if (!adminKey) throw Error('Provide SITEPROOF_SUPABASE_ADMIN_KEY for account provisioning')
  const settings = await fetch(url + '/auth/v1/settings', {headers: {apikey: key}})
  if (!settings.ok || (await settings.json()).disable_signup !== true) throw Error('Disable public Auth signups before provisioning')
  // Only this operator script uses the Auth Admin API. Application reads use employee sessions.
  const clientOptions = {auth: {autoRefreshToken: false, persistSession: false}}
  const admin = createClient(url, adminKey, clientOptions)
  const employee = createClient(url, key, clientOptions)
  const secretsPath = '.env.phase2-test.local'
  if (!existsSync(secretsPath)) {
    writeFileSync(secretsPath, 'SITEPROOF_TEST_PASSWORD=' + randomBytes(32).toString('base64url') + '\n', {mode: 0o600, flag: 'wx'})
  }
  const password = readFileSync(secretsPath, 'utf8').trim().split('=')[1]
  if (!password || !/^[\w-]{40,}$/.test(password)) throw Error('Invalid synthetic test password file')
  const existing = new Map()
  for (let page = 1; ; page++) {
    const result = await admin.auth.admin.listUsers({page, perPage: 200})
    if (result.error) throw Error('Cannot read project Auth users')
    for (const account of result.data.users) existing.set(account.email, account)
    if (result.data.users.length < 200) break
  }
  for (const role of ['worker', 'supervisor', 'operations', 'admin', 'revoked', 'inactive', 'isolated']) {
    const email = role + '@siteproof.example'
    if (existing.has(email)) {
      if (existing.get(email).app_metadata.siteproof_fixture !== 'phase2') {
        throw Error('A synthetic email is in use by an unmarked account')
      }
      const signedIn = await employee.auth.signInWithPassword({email, password})
      if (signedIn.error) throw Error('Existing synthetic account uses a different test password')
    } else {
      const result = await admin.auth.admin.createUser({email, password, email_confirm: true, app_metadata: {siteproof_fixture: 'phase2'}})
      if (result.error) throw Error('Cannot create a synthetic account')
    }
  }
  runSql('supabase/phase2-demo.sql', true)
}
