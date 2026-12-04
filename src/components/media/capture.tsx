'use client'

import {useEffect, useRef, useState} from 'react'
import {useTranslations} from 'next-intl'
import {Button} from '@/components/ui/button'
import {maxReportMediaBytes} from '@/lib/workflow/domain'
import {encodeVoice, voiceRate, voiceSeconds} from '@/lib/media/wav'
import {LocalMediaPreview} from './preview'

export type CapturedMedia = {id: string; kind: 'photo' | 'voice'; file: File}

async function preparePhoto(file: File) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) || file.size > 20 * 1024 * 1024) throw new Error()
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error()
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.8))
    if (!blob?.size || blob.size > maxReportMediaBytes) throw new Error()
    return new File([blob], 'photo.jpg', {type: 'image/jpeg'})
  } finally {
    bitmap.close()
  }
}

export function ReportMediaCapture({files, setFiles, disabled, onBusy}: {
  files: CapturedMedia[]; setFiles: (files: CapturedMedia[]) => void; disabled: boolean; onBusy: (busy: boolean) => void
}) {
  const t = useTranslations('media')
  const [status, setStatus] = useState<'idle' | 'working' | 'initialising' | 'recording'>('idle')
  const [error, setError] = useState<'photoFailed' | 'voiceFailed' | 'voiceTimeout' | 'voicePermission' | 'voiceMissing' | null>(null)
  const pending = useRef<AbortController | null>(null)
  const stopVoice = useRef<(() => void) | null>(null)
  useEffect(() => () => pending.current?.abort(), [])

  function begin(status: 'working' | 'initialising' = 'working') {
    const task = new AbortController()
    pending.current = task
    setError(null)
    setStatus(status)
    onBusy(true)
    return task
  }

  function end(task: AbortController, kind: 'photo' | 'voice', file?: File, failure?: typeof error) {
    if (task.signal.aborted) return
    task.abort()
    pending.current = null
    stopVoice.current = null
    setStatus('idle')
    onBusy(false)
    if (file) setFiles([...files, {id: crypto.randomUUID(), kind, file}])
    else setError(failure === undefined ? kind === 'photo' ? 'photoFailed' : 'voiceFailed' : failure)
  }

  async function photo(file: File) {
    const task = begin()
    try { end(task, 'photo', await preparePhoto(file)) }
    catch { end(task, 'photo') }
  }

  async function record() {
    const task = begin('initialising')
    const deadline = setTimeout(() => end(task, 'voice', undefined, 'voiceTimeout'), 12_000)
    task.signal.addEventListener('abort', () => clearTimeout(deadline), {once: true})
    try {
      const context = new AudioContext({sampleRate: voiceRate})
      task.signal.addEventListener('abort', () => { void context.close().catch(() => {}) }, {once: true})
      if (context.sampleRate !== voiceRate || !context.audioWorklet) throw new Error()
      const microphone = navigator.mediaDevices.getUserMedia({audio: {channelCount: 1}}).then(stream => {
        const stopTracks = () => stream.getTracks().forEach(track => track.stop())
        if (task.signal.aborted) stopTracks()
        else task.signal.addEventListener('abort', stopTracks, {once: true})
        return {stream, stopTracks}
      })
      const [{stream, stopTracks}] = await Promise.all([microphone, context.resume()])
      if (task.signal.aborted) return
      await context.audioWorklet.addModule('/voice-recorder.js')
      if (task.signal.aborted) return
      const node = new AudioWorkletNode(context, 'siteproof-voice', {
        channelCount: 1, channelCountMode: 'explicit', processorOptions: {maxSamples: voiceRate * voiceSeconds},
      })
      let fallback: ReturnType<typeof setTimeout> | undefined
      function stop() {
        if (fallback) return
        node.port.postMessage('stop')
        stopTracks()
        fallback = setTimeout(() => end(task, 'voice'), 1000)
      }
      const timer = setTimeout(stop, voiceSeconds * 1000)
      task.signal.addEventListener('abort', () => { clearTimeout(timer); clearTimeout(fallback); node.port.close() }, {once: true})
      node.onprocessorerror = () => end(task, 'voice')
      node.port.onmessage = ({data}: MessageEvent<Int16Array>) => end(task, 'voice', data.length
        ? new File([encodeVoice(data)], 'voice.wav', {type: 'audio/wav'}) : undefined)
      stopVoice.current = stop
      context.createMediaStreamSource(stream).connect(node).connect(context.destination)
      clearTimeout(deadline)
      setStatus('recording')
    } catch (cause) {
      const name = cause instanceof DOMException ? cause.name : ''
      end(task, 'voice', undefined, name === 'NotAllowedError' || name === 'SecurityError' ? 'voicePermission'
        : name === 'NotFoundError' ? 'voiceMissing' : 'voiceFailed')
    }
  }

  return <fieldset className="space-y-3" disabled={disabled}>
    <legend className="font-semibold">{t('evidence')}</legend>
    <div className="flex flex-wrap gap-2">
      {([['camera', 'environment'], ['gallery', undefined]] as const).map(([label, camera]) => (
        <label key={label} className="inline-flex min-h-12 cursor-pointer items-center border border-edge px-3 focus-within:ring-2 focus-within:ring-primary">
          {t(label)}
          <input type="file" aria-label={t(label)} accept="image/*" capture={camera}
            className="sr-only"
            disabled={status !== 'idle' || files.filter(file => file.kind === 'photo').length >= 2}
            onChange={event => {
              const selected = event.target.files?.[0]
              event.target.value = ''
              if (selected) void photo(selected)
            }} />
        </label>
      ))}
      {status === 'recording'
        ? <Button type="button" onClick={() => stopVoice.current?.()}>{t('stopVoice')}</Button>
        : status === 'initialising'
          ? <Button type="button" variant="outline" onClick={() => {
            if (pending.current) end(pending.current, 'voice', undefined, null)
          }}>{t('cancelVoice')}</Button>
          : <Button type="button" variant="outline" disabled={status !== 'idle' || files.some(file => file.kind === 'voice')} onClick={record}>{t('recordVoice')}</Button>}
    </div>
    <p className="text-sm text-muted">{t('limits')}</p>
    {status === 'initialising' && <p role="status">{t('startingVoice')}</p>}
    {status === 'recording' && <p role="status">{t('recording')}</p>}
    {error && <p role="alert">{t(error)}</p>}
    {files.map(item => <div key={item.id} className="space-y-2 border border-line p-2">
      <LocalMediaPreview kind={item.kind} file={item.file} />
      <Button type="button" variant="outline" disabled={status !== 'idle'} onClick={() => setFiles(files.filter(file => file.id !== item.id))}>
        {t(item.kind === 'photo' ? 'removePhoto' : 'removeVoice')}
      </Button>
    </div>)}
  </fieldset>
}
