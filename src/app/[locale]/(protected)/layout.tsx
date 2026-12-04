import type {ReactNode} from 'react'
import {WorkerNavigation} from '@/components/worker/navigation'
import {requireEmployee} from '@/lib/supabase/access'

export default async function ProtectedLayout({children}: {children: ReactNode}) {
  const {profile} = await requireEmployee()
  return (
    <div className="worker-main lg:grid lg:grid-cols-[13rem_minmax(0,1fr)]">
      <WorkerNavigation worker={profile.role !== 'admin'} dashboard={profile.role === 'admin' || profile.role === 'operations'} />
      <div className="workspace-content min-w-0 py-6 md:py-9 lg:border-l lg:border-line lg:px-10 xl:px-12">{children}</div>
    </div>
  )
}
