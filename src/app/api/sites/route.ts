import {NextResponse} from 'next/server'
import {getAccess, readSites} from '@/lib/supabase/access'

export async function GET() {
  const headers = {'Cache-Control': 'private, no-store'}
  const failure = (code: string, status: number) =>
    NextResponse.json({code, requestId: crypto.randomUUID()}, {status, headers})
  try {
    const access = await getAccess()
    if (access.status === 'unauthenticated') return failure('authentication_required', 401)
    if (access.status === 'inactive') return failure('inactive_account', 403)
    if (access.status === 'unavailable') return failure('sites_unavailable', 503)
    return NextResponse.json({sites: await readSites(access)}, {headers})
  } catch {
    return failure('sites_unavailable', 503)
  }
}
