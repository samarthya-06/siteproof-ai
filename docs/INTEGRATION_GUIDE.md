# Integration guide

SiteProof owns installation reports, issues and their audit history. It can consume read-only context from authorised systems that own projects, employees, sites and orders. Public descriptions of Imperio's CRM, order tracking, dealer quotation portal, staff intranet, attendance and product knowledge applications describe potential integration points. Their API contracts and compatibility are unknown.

```ts
interface ExternalReference {
  provider: string
  kind: 'project' | 'employee' | 'site' | 'order'
  id: string
}

interface IntegrationProvider {
  listProjects(scope: VerifiedScope): Promise<ExternalProject[]>
  listEmployees(scope: VerifiedScope): Promise<ExternalEmployee[]>
  listAssignedSites(scope: VerifiedScope, employee: ExternalReference): Promise<ExternalSite[]>
  getOrderContext(scope: VerifiedScope, project: ExternalReference): Promise<ExternalOrderContext[]>
  resolveLocalId(scope: VerifiedScope, reference: ExternalReference): Promise<string | null>
}
```

`VerifiedScope` comes from the server and carries organisation and actor identity. The adapter validates reference kinds and scope. DTOs carry external reference and display label plus relevant parent refs (site → project, order → project) and minimal active status/installation context. Resolve local IDs for projects, employees and sites using the scoped mapping table. Order references remain external in P0 and resolve to null. SiteProof membership and Auth remain the access decision for every request.

Phase 2 adds fixture-backed reads for the walkthrough and isolated negative fixtures. A real adapter needs signed-off field mappings, least-privilege access through documented APIs or approved read-only views, schema validation, bounded timeout/retry and sanitised integration events. Stage and review incoming membership changes before they alter local access. Preserve the latest curated local context if the upstream is unavailable and show its freshness when relevant. Private company endpoints and records require explicit authorisation.
