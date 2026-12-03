'use client'

import {useState} from 'react'
import {useTranslations} from 'next-intl'
import {Button} from '@/components/ui/button'
import {categories, priorities} from '@/lib/workflow/domain'
import {field} from './fields'
import {WorkflowForm} from './form'

export function Drafts({id}: {id: string}) {
  const [count, setCount] = useState(1)
  const t = useTranslations('workflow')
  const category = useTranslations('category')
  const priority = useTranslations('priority')
  return (
    <WorkflowForm mode="confirm" id={id} label={t('confirm')}>
      {Array.from({length: count}, (_, index) => (
        <fieldset key={index} className="space-y-3 border border-line p-3">
          <legend className="px-1 font-semibold">{t('draft', {number: index + 1})}</legend>
          <label className="block">{t('title')}<input name="title" className={field} maxLength={160} required /></label>
          <label className="block">{t('description')}<textarea name="description" className={field} maxLength={4000} required /></label>
          <label className="block">{t('location')}<input name="location" className={field} maxLength={160} required /></label>
          <label className="block">{t('category')}<select name="category" className={field}>
            {categories.map(value => <option key={value} value={value}>{category(value)}</option>)}</select></label>
          <label className="block">{t('priority')}<select name="priority" className={field} defaultValue="normal">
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
