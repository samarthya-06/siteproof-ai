import type {requireEmployee} from '@/lib/supabase/access'
import {readSites} from '@/lib/supabase/access'

type Access = Awaited<ReturnType<typeof requireEmployee>>
export type VerifiedScope = {organisationId: string; actorId: string}
type Kind = 'project' | 'employee' | 'site' | 'order'
export type ExternalReference = {provider: string; kind: Kind; id: string}
type ExternalRecord = {reference: ExternalReference; label: string; active: boolean}
type ExternalSite = ExternalRecord & {project: ExternalReference}
type ExternalOrderContext = ExternalRecord & {project: ExternalReference; installation: string}

export interface IntegrationProvider {
  listProjects(scope: VerifiedScope): Promise<ExternalRecord[]>
  listEmployees(scope: VerifiedScope): Promise<ExternalRecord[]>
  listAssignedSites(scope: VerifiedScope, employee: ExternalReference): Promise<ExternalSite[]>
  getOrderContext(scope: VerifiedScope, project: ExternalReference): Promise<ExternalOrderContext[]>
  resolveLocalId(scope: VerifiedScope, reference: ExternalReference): Promise<string | null>
}

const synthetic = new Map([
  ['10000000-0000-4000-8000-000000000001', {
    project: '20000000-0000-4000-8000-000000000001',
    sites: new Map([['30000000-0000-4000-8000-000000000001', 'cedar-b'], ['30000000-0000-4000-8000-000000000002', 'cedar-c']]),
    name: 'cedar-court',
  }],
  ['10000000-0000-4000-8000-000000000002', {
    project: '20000000-0000-4000-8000-000000000002',
    sites: new Map([['30000000-0000-4000-8000-000000000003', 'isolated-a']]),
    name: 'isolated-demo',
  }],
])

const ref = (kind: Kind, id: string): ExternalReference => ({provider: 'siteproof-mock', kind, id})
const matches = (value: ExternalReference, expected: ExternalReference) =>
  value.provider === expected.provider && value.kind === expected.kind && value.id === expected.id

export function mockIntegration(access: Access): IntegrationProvider {
  const {profile, client} = access
  function fixture(scope: VerifiedScope) {
    if (scope.actorId !== profile.id || scope.organisationId !== profile.organisation_id) throw new Error('Invalid integration scope')
    return synthetic.get(scope.organisationId)
  }

  async function listProjects(scope: VerifiedScope) {
    const data = fixture(scope)
    if (!data) return []
    const result = await client.from('projects').select('name').eq('organisation_id', scope.organisationId)
      .eq('id', data.project).eq('status', 'active').maybeSingle()
    if (result.error) throw new Error('Unable to read mock project context')
    return result.data ? [{reference: ref('project', data.name), label: result.data.name, active: true}] : []
  }

  async function listEmployees(scope: VerifiedScope) {
    if (!fixture(scope)) return []
    const result = await client.from('profiles').select('id, display_name').eq('organisation_id', scope.organisationId).eq('active', true)
    if (result.error) throw new Error('Unable to read mock employee context')
    return result.data.map(employee => ({reference: ref('employee', employee.id), label: employee.display_name, active: true}))
  }

  async function listAssignedSites(scope: VerifiedScope, employee: ExternalReference) {
    const data = fixture(scope)
    if (!data || !matches(employee, ref('employee', profile.id))) return []
    const [visible, memberships] = await Promise.all([
      readSites(access),
      client.from('site_members').select('site_id').eq('organisation_id', scope.organisationId).eq('profile_id', profile.id).eq('active', true),
    ])
    if (memberships.error) throw new Error('Unable to read mock assignment context')
    const assigned = new Set(memberships.data.map(row => row.site_id))
    return visible.flatMap(site => {
      const externalId = data.sites.get(site.id)
      return externalId && assigned.has(site.id)
        ? [{reference: ref('site', externalId), label: site.label, active: true, project: ref('project', data.name)}]
        : []
    })
  }

  async function getOrderContext(scope: VerifiedScope, project: ExternalReference) {
    const [visible] = await listProjects(scope)
    return visible && matches(project, visible.reference) ? [{
      reference: ref('order', 'order-' + project.id),
      project: visible.reference,
      label: 'Synthetic installation order',
      installation: 'Railing installation',
      active: true,
    }] : []
  }

  async function resolveLocalId(scope: VerifiedScope, reference: ExternalReference) {
    const data = fixture(scope)
    if (!data || reference.provider !== 'siteproof-mock') return null
    if (reference.kind === 'project') {
      return (await listProjects(scope)).some(project => matches(reference, project.reference)) ? data.project : null
    }
    if (reference.kind === 'employee') {
      return (await listEmployees(scope)).some(employee => matches(reference, employee.reference)) ? reference.id : null
    }
    if (reference.kind === 'site') {
      const sites = await readSites(access)
      return sites.find(site => data.sites.get(site.id) === reference.id)?.id ?? null
    }
    return null
  }

  return {listProjects, listEmployees, listAssignedSites, getOrderContext, resolveLocalId}
}
