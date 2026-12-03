import {cache} from 'react'
import {getLocale} from 'next-intl/server'
import {redirect} from 'next/navigation'
import {z} from 'zod'
import {serverClient} from './server'

export const employeeRole = z.enum(['worker', 'supervisor', 'operations', 'admin'])
const employee = z.object({
  id: z.uuid(),
  organisation_id: z.uuid(),
  display_name: z.string(),
  role: employeeRole,
})

export const getAccess = cache(async () => {
  const client = await serverClient()
  if (!client) return {status: 'unauthenticated'} as const
  const {data, error} = await client.auth.getUser()
  if (error && error.name !== 'AuthSessionMissingError' && ![400, 401, 403].includes(error.status ?? 0)) {
    return {status: 'unavailable'} as const
  }
  if (!data?.user) return {status: 'unauthenticated'} as const
  const result = await client.from('profiles')
    .select('id, organisation_id, display_name, role')
    .eq('id', data.user.id).eq('active', true).maybeSingle()
  if (result.error) return {status: 'unavailable'} as const
  if (!result.data) return {status: 'inactive'} as const
  const profile = employee.safeParse(result.data)
  if (!profile.success) return {status: 'unavailable'} as const
  return {status: 'active', client, profile: profile.data} as const
})

export async function requireEmployee(workerOnly = false) {
  const access = await getAccess()
  if (access.status !== 'active') {
    const locale = await getLocale()
    const query = access.status === 'unauthenticated' ? '' : '?error=' + access.status
    redirect('/' + locale + '/login' + query)
  }
  if (workerOnly && access.profile.role !== 'worker') redirect('/' + await getLocale())
  return access
}

export async function readSites(access: Awaited<ReturnType<typeof requireEmployee>>) {
  const {data, error} = await access.client.from('sites')
    .select('id, label, project:projects!inner(id, name)')
    .eq('organisation_id', access.profile.organisation_id)
    .eq('active', true).eq('project.status', 'active').order('label').order('id')
  if (error) throw new Error('Unable to read scoped sites')
  return z.array(z.object({
    id: z.uuid(),
    label: z.string(),
    project: z.object({id: z.uuid(), name: z.string()}),
  })).parse(data)
}
