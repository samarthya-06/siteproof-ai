import 'server-only'
import {createClient} from '@supabase/supabase-js'
import {WorkflowError} from '@/lib/workflow/data'
import {supabaseConfig} from './config'

export function evidenceClient() {
  const config = supabaseConfig()
  const secret = process.env.SITEPROOF_EVIDENCE_STORAGE_KEY
  if (!config || !secret) throw new WorkflowError(503)
  return createClient(config.url, secret, {auth: {persistSession: false, autoRefreshToken: false}})
}
