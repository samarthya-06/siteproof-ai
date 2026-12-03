'use client'

import {useState} from 'react'
import {useTranslations} from 'next-intl'
import {Button} from '@/components/ui/button'
import {categories, priorities, type ReviewDraft} from '@/lib/workflow/domain'
import {field} from './fields'
import {WorkflowForm} from './form'

export function Drafts({id, revision, initial, suggested}: {
  id: string; revision: number; initial: ReviewDraft[]; suggested: ReviewDraft[]
}) {
  const [expectedRevision, setRevision] = useState(revision)
  const [loaded, setLoaded] = useState(false)
  const [count, setCount] = useState(initial.length || 1)
  const ai = useTranslations('ai')
  const values = loaded ? suggested : initial
  const t = useTranslations('workflow')
  const category = useTranslations('category')
  const priority = useTranslations('priority')
  return (
    <WorkflowForm mode="confirm" id={id} version={expectedRevision} label={t('confirm')} saveLabel={ai('save')} onSaved={setRevision}>
      {suggested.length > 0 && !loaded && <Button type="button" variant="outline" onClick={() => {
        setCount(suggested.length)
        setLoaded(true)
      }}>{ai('useDrafts')}</Button>}
      {Array.from({length: count}, (_, index) => (
        <fieldset key={String(loaded) + index} className="space-y-3 border border-line p-3">
          <legend className="px-1 font-semibold">{t('draft', {number: index + 1})}</legend>
          <label className="block">{t('title')}<input name="title" defaultValue={values[index]?.title} className={field} maxLength={160} required /></label>
          <label className="block">{t('description')}<textarea name="description" defaultValue={values[index]?.description} className={field} maxLength={4000} required /></label>
          <label className="block">{t('location')}<input name="location" defaultValue={values[index]?.location ?? ''} className={field} maxLength={160} /></label>
          <label className="block">{t('category')}<select name="category" defaultValue={values[index]?.category} className={field}>
            {categories.map(value => <option key={value} value={value}>{category(value)}</option>)}</select></label>
          <label className="block">{t('priority')}<select name="priority" className={field} defaultValue={values[index]?.priority ?? 'normal'}>
            {priorities.map(value => <option key={value} value={value}>{priority(value)}</option>)}</select></label>
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={count === 20} onClick={() => setCount(count + 1)}>{t('addDraft')}</Button>
        {count > 1 && <Button type="button" variant="outline" onClick={() => setCount(count - 1)}>{t('removeDraft')}</Button>}
      </div>
    </WorkflowForm>
  )
}
