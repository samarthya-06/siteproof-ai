'use client'

import {useCallback, useState} from 'react'
import {useTranslations} from 'next-intl'
import {Button} from '@/components/ui/button'

function MediaView({kind, source, label}: {kind: 'photo' | 'voice'; source: string | Blob; label: string}) {
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) return
    const local = typeof source !== 'string'
    const url = local ? URL.createObjectURL(source) : source
    element.setAttribute('src', url)
    return () => {
      element.removeAttribute('src')
      if (local) URL.revokeObjectURL(url)
    }
  }, [source])

  if (kind === 'voice') return <audio ref={ref} controls preload="none" aria-label={label} className="w-full" />
  // eslint-disable-next-line @next/next/no-img-element -- use the original blob or private signed URL without a public image proxy
  return <img ref={ref} alt={label} className="max-h-80 w-full object-contain" referrerPolicy="no-referrer" />
}

export function LocalMediaPreview({kind, file}: {kind: 'photo' | 'voice'; file: File}) {
  const t = useTranslations('media')
  return <MediaView kind={kind} source={file} label={t(kind)} />
}

export function ReportMediaPreview({id, kind}: {id: string; kind: 'photo' | 'voice'}) {
  const t = useTranslations('media')
  const [url, setUrl] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'failed'>('idle')
  async function open() {
    setStatus('loading')
    try {
      const response = await fetch('/api/media/' + id + '/access?source=report', {cache: 'no-store'})
      if (!response.ok) throw new Error()
      setUrl((await response.json()).url)
      setStatus('idle')
    } catch { setStatus('failed') }
  }
  return <div className="space-y-2 border border-line p-3">
    <Button type="button" variant="outline" disabled={status === 'loading'} onClick={open}>{t(kind === 'photo' ? 'showPhoto' : 'playVoice')}</Button>
    {status === 'failed' && <p role="alert">{t('previewFailed')}</p>}
    {url && <MediaView kind={kind} source={url} label={t(kind)} />}
  </div>
}
