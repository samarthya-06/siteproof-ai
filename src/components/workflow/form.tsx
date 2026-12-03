'use client'

import {useCallback, useRef, useState, type FormEvent, type ReactNode} from 'react'
import {useRouter} from 'next/navigation'
import {useLocale, useTranslations} from 'next-intl'
import {Button} from '@/components/ui/button'
import {deadlineInputValue} from '@/lib/workflow/domain'
import {ReportMediaCapture, type CapturedMedia} from '@/components/media/capture'
import {field, maxUploadSize} from './fields'

type Mode = 'report' | 'confirm' | 'assign' | 'start' | 'resolve' | 'verify' | 'close' | 'reopen'
const codes = ['invalid','authentication','forbidden','missing','conflict','tooLarge','badPhoto','tryLater','unavailable']

async function request(url: string, payload?: unknown, file?: File, method = 'POST') {
  const response = await fetch(url, file ? {method: 'PUT', headers: {'Content-Type': file.type}, body: file} :
    payload !== undefined ? {method, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)} : undefined)
  const data = await response.json()
  if (!response.ok) throw new Error(codes.includes(data.code) ? data.code : 'unavailable')
  return data
}

export function WorkflowForm({mode, id, version, label, children, saveLabel, onSaved}: {
  mode: Mode; id?: string; version?: number; label: string; children?: ReactNode; saveLabel?: string; onSaved?: (revision: number) => void
}) {
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [capturing, setCapturing] = useState(false)
  const [files, setFiles] = useState<CapturedMedia[]>([])
  const frozen = useRef<{signature: string; id: string; capturedAt: string} | null>(null)
  const router = useRouter()
  const locale = useLocale()
  const t = useTranslations('workflow')
  const savedLabel = useTranslations('ai')('saved')
  const mediaText = useTranslations('media')

  function identity(signature: string) {
    if (frozen.current?.signature !== signature) {
      frozen.current = {signature, id: crypto.randomUUID(), capturedAt: new Date().toISOString()}
    }
    return frozen.current
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || capturing) return
    setBusy(true)
    setError('')
    setSaved(false)
    const save = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'save-drafts'
    const form = new FormData(event.currentTarget)
    const value = (key: string) => String(form.get(key) ?? '').trim()
    try {
      if (mode === 'report') {
        const siteId = value('siteId')
        const notes = value('notes')
        if (!notes && !files.length) throw new Error('invalid')
        const {id: clientReportId, capturedAt} = identity(JSON.stringify([siteId, notes, files.map(item => item.id)]))
        const media = await Promise.all(files.map(async ({id, kind, file}) => ({
          clientMediaId: id, kind, mime: file.type, size: file.size,
          sha256: Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())), byte => byte.toString(16).padStart(2, '0')).join(''),
        })))
        const {reportId, uploadedMediaIds} = await request('/api/reports', {clientReportId, siteId, capturedAt, notes: notes || undefined, media})
        for (const item of files) {
          if (!uploadedMediaIds.includes(item.id)) await request('/api/reports/' + reportId + '/media/' + item.id, undefined, item.file)
        }
        const path = '/api/reports/' + reportId
        await request(path + '/finalise', {})
        try {
          const first = await request(path + '/ai', {})
          if (first.status === 'extracting' && first.stage === 'extract') await request(path + '/ai', {})
        } catch {
          // The report is already saved. The supervisor can resume from its review screen.
        }
        router.push('/' + locale + '/reports/' + reportId)
      } else if (mode === 'confirm') {
        const drafts = form.getAll('title').map((_, index) => Object.fromEntries(
          ['title', 'description', 'location', 'category', 'priority'].map(name => [name, name === 'location' ? String(form.getAll(name)[index] ?? '').trim() || null : form.getAll(name)[index]]),
        ))
        const payload = {expectedRevision: version ?? 0, drafts}
        if (save) {
          const {revision} = await request('/api/reports/' + id + '/drafts', payload, undefined, 'PATCH')
          onSaved?.(revision)
          setSaved(true)
        } else await request('/api/reports/' + id + '/confirm', payload)
        router.refresh()
      } else {
        let fields = {}
        if (mode === 'assign') {
          const reason = value('reason')
          fields = {assigneeId: value('assigneeId'), departmentId: value('departmentId'),
            dueAt: new Date(value('dueAt')).toISOString(), priority: value('priority'),
            blocksInstallation: form.has('blocksInstallation'), ...(reason ? {reason} : {})}
        } else if (mode === 'resolve') {
          const photo = form.get('photo')
          if (!(photo instanceof File) || !photo.size) throw new Error('badPhoto')
          if (photo.size > maxUploadSize) throw new Error('tooLarge')
          const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await photo.arrayBuffer())).join(',')
          const attachment = identity(hash).id
          await request('/api/issues/' + id + '/attachments/' + attachment, undefined, photo)
          fields = {notes: value('notes'), evidenceIds: [attachment]}
        } else if (mode === 'reopen') fields = {reason: value('reason')}
        await request('/api/issues/' + id + '/actions', {action: mode, expectedVersion: version, ...fields})
        router.refresh()
      }
    } catch (failure) {
      setError(failure instanceof Error && codes.includes(failure.message) ? failure.message : 'unavailable')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      {children}
      {mode === 'report' && <ReportMediaCapture files={files} setFiles={setFiles} disabled={busy} onBusy={setCapturing} />}
      {error && <p className="text-red-800" role="alert">{mode === 'report' && error === 'badPhoto' ? mediaText('invalidUpload') : t(error)}</p>}
      {saved && <p role="status">{savedLabel}</p>}
      <div className="flex flex-wrap gap-2">
        {saveLabel && <Button type="submit" value="save-drafts" variant="outline" disabled={busy}>{saveLabel}</Button>}
        <Button type="submit" disabled={busy || capturing}>{busy ? t('saving') : mode === 'report' && error ? mediaText('retry') : label}</Button>
      </div>
    </form>
  )
}

export function AssignmentDeadline({dueAt}: {dueAt: string | null}) {
  const prefill = useCallback((input: HTMLInputElement | null) => {
    if (input) input.value = deadlineInputValue(dueAt)
  }, [dueAt])

  return <input ref={prefill} type="datetime-local" name="dueAt" step="any" required className={field} />
}

export function EvidenceButton({id}: {id: string}) {
  const t = useTranslations('workflow')
  const [failed, setFailed] = useState(false)
  async function open() {
    setFailed(false)
    try {
      const data = await request('/api/media/' + id + '/access')
      window.location.assign(data.url)
    } catch { setFailed(true) }
  }
  return <div><Button type="button" variant="outline" onClick={open}>{t('openPhoto')}</Button>
    {failed && <p role="alert">{t('unavailable')}</p>}</div>
}
