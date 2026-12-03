export type Report = {
  id: string
  kind: 'shortage' | 'drawing' | 'readiness'
  status: 'reviewed' | 'assigned' | 'closed'
  date: string
  note: string
  noteLocale: 'mr-IN' | 'en-IN'
}

export const demo = {
  worker: {name: 'Meera', id: 'DEMO-104'},
  site: {name: 'Cedar Court', tower: 'B'},
  reports: [
    {id: 'SP-103', kind: 'shortage', status: 'reviewed', date: '2026-11-30', note: 'तिसरा मजला, two clamps missing, base channel drawing शी जुळत नाही.', noteLocale: 'mr-IN'},
    {id: 'SP-102', kind: 'drawing', status: 'assigned', date: '2026-11-28', note: 'Check the base channel against the latest drawing before fitting.', noteLocale: 'en-IN'},
    {id: 'SP-101', kind: 'readiness', status: 'closed', date: '2026-11-26', note: 'Installation access was cleared after the landing was tidied.', noteLocale: 'en-IN'},
  ] satisfies Report[],
  work: [] as {reportId: string}[],
}
