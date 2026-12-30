import { expect, test } from 'claude-code/testing'

import { changeWords, formChange, formHtml, parseFormLine, savedText } from './form'
import type { FormData } from './form'
import { DEFAULTS } from './settings'
import type { Settings } from './settings'

const DATA: FormData = {
  settings: DEFAULTS,
  engine: 'NVDA',
  voices: [
    { name: 'Microsoft Zira Desktop', culture: 'English (United States)', gender: 'Female', current: true },
    { name: 'Microsoft <David>', culture: '', gender: 'Male', current: false },
  ],
  edgeVoices: [{ name: 'en-US-AriaNeural', culture: 'en-US', gender: 'Female', current: true }],
  edgeNote: '',
  sounds: {
    done: [
      { name: 'done-1.wav', path: 'C:\\p\\done-1.wav', isCustom: false },
      { name: 'mine.wav', path: 'C:\\me\\mine.wav', isCustom: true },
    ],
    start: [],
    attention: [],
    error: [],
    agentstart: [],
    agentdone: [],
  },
  section: null,
}

// What the page sends back when nothing on it was touched.
function untouched(settings: Settings): Record<string, unknown> {
  return JSON.parse(JSON.stringify(settings)) as Record<string, unknown>
}

test('the page has every setting, with the value in use chosen', () => {
  const html = formHtml(DATA)
  expect(html).toContain('<title>Blind Claude settings</title>')
  expect(html).toContain('<input type="radio" name="level" value="some" checked>')
  expect(html).toContain('<input type="radio" name="level" value="all">')
  expect(html).toContain('<option value="" selected>System default</option>')
  expect(html).toContain('<option value="Microsoft Zira Desktop">Microsoft Zira Desktop, English (United States)</option>')
  expect(html).toContain('id="rate" value="0" min="-10" max="10"')
  expect(html).toContain('<option value="mine.wav">mine.wav, added by you</option>')
  expect(html).toContain('<input type="checkbox" id="prompts" checked>')
  for (const id of ['speech', 'edge', 'updates', 'clean', 'sounds', 'changes', 'prompts']) expect(html).toContain(`<h2 id="part-${id}" tabindex="-1">`)
})

test('every field has a label, and names from the computer are escaped', () => {
  const html = formHtml(DATA)
  expect(html).toContain('Microsoft &lt;David&gt;')
  expect(html).not.toContain('Microsoft <David>')
  const ids = [...html.matchAll(/<(?:select|input type="(?:number|text)") id="([^"]+)"/g)].map(m => m[1])
  expect(ids.length).toBeGreaterThan(8)
  for (const id of ids) expect(html).toContain(`<label for="${id}">`)
})

test('a voice or sound in use but no longer listed is still offered', () => {
  const settings: Settings = {
    ...DEFAULTS,
    voice: 'Gone Voice',
    edgeVoice: 'de-DE-KatjaNeural',
    soundEvents: { ...DEFAULTS.soundEvents, start: { isOn: true, pick: 'old.wav' } },
    changes: { ...DEFAULTS.changes, editor: 'C:\\tools\\edit.exe' },
  }
  const html = formHtml({ ...DATA, settings })
  expect(html).toContain('<option value="Gone Voice" selected>Gone Voice</option>')
  expect(html).toContain('<option value="de-DE-KatjaNeural" selected>')
  expect(html).toContain('<option value="old.wav" selected>old.wav, missing</option>')
  expect(html).toContain('<option value="C:\\tools\\edit.exe" selected>')
})

test('without a list of Edge voices the name is typed', () => {
  const html = formHtml({ ...DATA, edgeVoices: null, edgeNote: 'The edge-tts program was not found.' })
  expect(html).toContain('<input type="text" id="edgeVoice" value="en-US-AriaNeural"')
  expect(html).toContain('The edge-tts program was not found.')
})

test('no two elements share an id', () => {
  const ids = [...formHtml(DATA).matchAll(/ id="([^"]+)"/g)].map(m => m[1])
  expect(new Set(ids).size).toBe(ids.length)
})

test('the page starts at the section asked for', () => {
  expect(formHtml({ ...DATA, section: 'sounds' })).toContain('var SECTION = "sounds";')
  expect(formHtml(DATA)).toContain('var SECTION = null;')
})

test('an untouched form changes nothing', () => {
  expect(formChange(DEFAULTS, untouched(DEFAULTS), DEFAULTS)).toEqual({})
  expect(savedText(changeWords(DEFAULTS, {}))).toBe('Settings window closed. Nothing was changed.')
})

test('only the fields that differ are changed', () => {
  const answer = { ...untouched(DEFAULTS), rate: 3, updates: 'summaries', voice: 'Microsoft Zira Desktop' }
  const change = formChange(DEFAULTS, answer, DEFAULTS)
  expect(change).toEqual({ rate: 3, updates: 'summaries', voice: 'Microsoft Zira Desktop' })
  expect(savedText(changeWords(DEFAULTS, change))).toBe('Settings saved. Voice Microsoft Zira Desktop. Rate 3. Task updates summaries.')
})

test('a setting changed by a command while the window was open is kept', () => {
  const now: Settings = { ...DEFAULTS, level: 'all', changes: { ...DEFAULTS.changes, context: 5 }, soundEvents: { ...DEFAULTS.soundEvents, done: { isOn: false, pick: 'random' } } }
  const answer = {
    ...untouched(DEFAULTS),
    clean: 'words',
    changes: { ...DEFAULTS.changes, isAuto: true },
    soundEvents: { ...DEFAULTS.soundEvents, error: { isOn: true, pick: 'error-2.wav' } },
  }
  const change = formChange(DEFAULTS, answer, now)
  expect(change.level).toBe(undefined)
  expect(change.clean).toBe('words')
  expect(change.changes).toEqual({ ...DEFAULTS.changes, context: 5, isAuto: true })
  expect(change.soundEvents?.done).toEqual({ isOn: false, pick: 'random' })
  expect(change.soundEvents?.error).toEqual({ isOn: true, pick: 'error-2.wav' })
  expect(changeWords(now, change)).toEqual(['Symbol cleaning words.', 'error sound plays error-2.wav.', 'Opening the change report after each turn on.'])
})

test('values the page should never send are left out', () => {
  const answer = { ...untouched(DEFAULTS), level: 'loudest', rate: 'fast', edgeVoice: 'bad voice!', volume: 250, voice: '', extra: 1 }
  expect(formChange(DEFAULTS, answer, DEFAULTS)).toEqual({})
  expect(formChange(DEFAULTS, 'nonsense', DEFAULTS)).toEqual({})
  expect(formChange({ ...DEFAULTS, voice: 'Microsoft Zira Desktop' }, { voice: '' }, DEFAULTS)).toEqual({ voice: null })
})

test('reads the lines the window script prints', () => {
  expect(parseFormLine('OPEN app')).toEqual({ kind: 'open', isApp: true })
  expect(parseFormLine('OPEN browser')).toEqual({ kind: 'open', isApp: false })
  expect(parseFormLine('CANCEL')).toEqual({ kind: 'cancel' })
  expect(parseFormLine('TIMEOUT')).toEqual({ kind: 'timeout' })
  expect(parseFormLine('ERROR no free port')).toEqual({ kind: 'error', text: 'no free port' })
  expect(parseFormLine('ANSWER {"settings":{"rate":2}}')).toEqual({ kind: 'answer', settings: { rate: 2 } })
  expect(parseFormLine('ANSWER not json')?.kind).toBe('error')
  expect(parseFormLine('something else')).toBe(null)
})

test('reads what the window asks to hear, and refuses the rest', () => {
  expect(parseFormLine('PREVIEW {"kind":"voice","voice":null,"rate":40,"volume":50}')).toEqual({ kind: 'preview', preview: { kind: 'voice', voice: null, rate: 10, volume: 50 } })
  expect(parseFormLine('PREVIEW {"kind":"edge","edgeVoice":"en-GB-RyanNeural","rate":1,"volume":100}')).toEqual({ kind: 'preview', preview: { kind: 'edge', edgeVoice: 'en-GB-RyanNeural', rate: 1, volume: 100 } })
  expect(parseFormLine('PREVIEW {"kind":"sound","event":"done","pick":"random"}')).toEqual({ kind: 'preview', preview: { kind: 'sound', event: 'done', pick: 'random' } })
  expect(parseFormLine('PREVIEW {"kind":"sound","event":"nope","pick":"random"}')).toBe(null)
  expect(parseFormLine('PREVIEW {"kind":"edge","edgeVoice":"x; rm","rate":1,"volume":100}')).toBe(null)
  expect(parseFormLine('PREVIEW {"kind":"voice","voice":"A","rate":"1","volume":100}')).toBe(null)
})
