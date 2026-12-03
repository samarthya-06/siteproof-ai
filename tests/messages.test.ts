import {describe, expect, it} from 'vitest'
import en from '../src/messages/en-IN.json'
import hi from '../src/messages/hi-IN.json'
import mr from '../src/messages/mr-IN.json'

function entries(value: Record<string, unknown>, prefix = ''): [string, string][] {
  return Object.entries(value).flatMap(([key, message]) => {
    const path = prefix + key
    return typeof message === 'string' ? [[path, message]] : entries(message as Record<string, unknown>, path + '.')
  })
}

describe.each([['Hindi', hi], ['Marathi', mr]] as const)('%s messages', (_, messages) => {
  it('matches English keys and interpolation variables', () => {
    const english = Object.fromEntries(entries(en))
    const translated = Object.fromEntries(entries(messages))
    expect(Object.keys(translated).sort()).toEqual(Object.keys(english).sort())
    for (const [key, text] of Object.entries(translated)) {
      expect(text.trim(), key).not.toBe('')
      expect(text.match(/\{\w+(?=[},])/g), key).toEqual(english[key].match(/\{\w+(?=[},])/g))
      expect(text, key).toMatch(/[\u0900-\u097f]/u)
    }
  })
})
