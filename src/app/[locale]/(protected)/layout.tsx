import type {ReactNode} from 'react'
import {WorkerNavigation} from '@/components/worker/navigation'
import {requireEmployee} from '@/lib/supabase/access'

export default async function ProtectedLayout({children}: {children: ReactNode}) {
  const {profile} = await requireEmployee()
  return (
    <div className="worker-main space-y-5">
      <WorkerNavigation worker={profile.role !== 'admin'} dashboard={profile.role === 'admin' || profile.role === 'operations'} />
      {children}
    </div>
  )
}
