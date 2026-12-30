// The settings window: a web page with every setting on it, what its
// answer changes, and the words that say what was saved. register.tsx
// gathers what the page lists, runs settings-form.ps1 to show it, and
// applies the answer.

import { CLEAN_MODES, DEFAULTS, EDGE_MODES, ENGINES, LEVELS, SOUND_EVENTS, UPDATE_MODES, clamp, editorName, isEdgeVoiceName, sanitize } from './settings'
import type { ChangeSettings, CleanMode, EdgeMode, Level, Settings, SoundChoice, SoundEvent, SpeechEngine, UpdateMode } from './settings'
import { EVENT_WORDS, isSoundEvent } from './sounds'
import type { SoundFile } from './sounds'
import type { Voice } from './speech'

// The window's title. settings-form.ps1 finds the window by it.
export const FORM_TITLE = 'Blind Claude settings'

export const FORM_SECTIONS = ['speech', 'edge', 'updates', 'clean', 'sounds', 'changes', 'prompts'] as const
export type FormSection = (typeof FORM_SECTIONS)[number]

// What the page lists beside the settings: the engine speaking now, the
// installed voices and the Edge voices on offer (null where they could not
// be listed), why the Edge voice cannot speak, if it cannot, each event's
// sound files, and the section to start in.
export type FormData = {
  settings: Settings
  engine: string
  voices: readonly Voice[] | null
  edgeVoices: readonly Voice[] | null
  edgeNote: string
  sounds: Record<SoundEvent, readonly SoundFile[]>
  section: FormSection | null
}

const LEVEL_WORDS: Record<Level, string> = {
  all: 'replies, every tool and its result',
  most: 'replies and actions such as edits and commands',
  some: 'the final answer only',
  none: 'nothing',
}

const ENGINE_WORDS: Record<SpeechEngine, string> = {
  auto: 'NVDA while it is running, otherwise the Windows voice',
  nvda: 'NVDA only, in its own voice and settings',
  windows: 'the Windows voice only',
}

const EDGE_WORDS: Record<EdgeMode, string> = {
  off: 'the Edge voice is not used',
  extras: 'it speaks task updates, the /progress answer and answers to queued messages',
  all: 'it speaks everything, and nothing is sent to NVDA or the Windows voice',
}

const UPDATE_WORDS: Record<UpdateMode, string> = {
  off: 'nothing is spoken about the work until the reply',
  summaries: "short summaries of Claude's thinking, such as what it is starting on",
  notes: 'the summaries, and what Claude writes between tool calls',
}

const CLEAN_WORDS: Record<CleanMode, string> = {
  on: 'remove symbols and emoji from what is shown',
  off: 'show output unchanged',
  words: 'remove symbols, and replace emoji with their names',
}

// Each event's name as the page and the saved summary say it.
export const EVENT_NAMES: Record<SoundEvent, string> = {
  done: 'done',
  start: 'start',
  attention: 'attention',
  error: 'error',
  agentstart: 'subagent start',
  agentdone: 'subagent done',
}

const EDITORS = ['auto', 'notepad++', 'notepad']

function esc(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

// JSON that is safe inside a script element.
function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
}

function radios<T extends string>(name: string, legend: string, values: readonly T[], words: Record<T, string>, chosen: T): string {
  const items = values.map(value => `<label><input type="radio" name="${name}" value="${esc(value)}"${value === chosen ? ' checked' : ''}> ${esc(value)}: ${esc(words[value])}</label>`)

  return `<fieldset><legend>${esc(legend)}</legend>\n${items.join('\n')}\n</fieldset>`
}

function option(value: string, label: string, chosen: string): string {
  return `<option value="${esc(value)}"${value.toLowerCase() === chosen.toLowerCase() ? ' selected' : ''}>${esc(label)}</option>`
}

function select(id: string, label: string, options: string[]): string {
  return `<div class="row"><label for="${id}">${esc(label)}</label>\n<select id="${id}">\n${options.join('\n')}\n</select></div>`
}

function check(id: string, label: string, isOn: boolean): string {
  return `<label class="row"><input type="checkbox" id="${id}"${isOn ? ' checked' : ''}> ${esc(label)}</label>`
}

function number(id: string, label: string, value: number, low: number, high: number, step: number): string {
  return `<div class="row"><label for="${id}">${esc(label)}</label>\n<input type="number" id="${id}" value="${value}" min="${low}" max="${high}" step="${step}" inputmode="numeric"></div>`
}

function button(id: string, label: string, extra = ''): string {
  return `<button type="button" id="${id}"${extra}>${esc(label)}</button>`
}

function voiceOptions(data: FormData): string[] {
  const chosen = data.settings.voice ?? ''
  const voices = data.voices ?? []
  const options = [option('', 'System default', chosen), ...voices.map(v => option(v.name, v.culture ? `${v.name}, ${v.culture}` : v.name, chosen))]
  const isListed = chosen === '' || voices.some(v => v.name.toLowerCase() === chosen.toLowerCase())

  return isListed ? options : [...options, option(chosen, chosen, chosen)]
}

function edgeVoiceField(data: FormData): string {
  const chosen = data.settings.edgeVoice
  const voices = data.edgeVoices ?? []
  if (voices.length === 0) {
    return `<div class="row"><label for="edgeVoice">Edge voice name, such as en-US-AriaNeural. The list of voices could not be fetched</label>\n<input type="text" id="edgeVoice" value="${esc(chosen)}" spellcheck="false" autocomplete="off"></div>`
  }
  const options = voices.map(v => option(v.name, v.gender ? `${v.name}, ${v.gender.toLowerCase()}` : v.name, chosen))
  const isListed = voices.some(v => v.name.toLowerCase() === chosen.toLowerCase())

  return select('edgeVoice', 'Edge voice. These are the voices in its language; /speak edge voice and a name reaches any other', isListed ? options : [option(chosen, chosen, chosen), ...options])
}

function soundRows(data: FormData, event: SoundEvent): string {
  const name = EVENT_NAMES[event]
  const choice = data.settings.soundEvents[event]
  const files = data.sounds[event]
  const options = [option('random', 'A random sound each time', choice.pick), ...files.map(f => option(f.name, f.isCustom ? `${f.name}, added by you` : f.name, choice.pick))]
  const isListed = choice.pick === 'random' || files.some(f => f.name.toLowerCase() === choice.pick.toLowerCase())
  if (!isListed) options.push(option(choice.pick, `${choice.pick}, missing`, choice.pick))

  return [
    `<h3>${esc(name)} sound, ${esc(EVENT_WORDS[event])}</h3>`,
    check(`sound-${event}-on`, `Play the ${name} sound`, choice.isOn),
    select(`sound-${event}-pick`, `Sound for ${name}`, options),
    button(`sound-${event}-play`, `Hear the ${name} sound`, ` data-play="${event}"`),
  ].join('\n')
}

function editorOptions(editor: string): string[] {
  const options = EDITORS.map(e => option(e, editorName(e), editor))

  return EDITORS.includes(editor.toLowerCase()) ? options : [...options, option(editor, editor, editor)]
}

const STYLE = `
:root { color-scheme: light dark; }
body { font: 1.15rem/1.5 "Segoe UI", system-ui, sans-serif; margin: 0; }
main { max-width: 46rem; margin: 0 auto; padding: 1rem 1.5rem 3rem; }
h1 { font-size: 1.7rem; }
h2 { font-size: 1.4rem; margin-top: 2rem; border-top: 2px solid currentColor; padding-top: 0.8rem; }
h3 { font-size: 1.15rem; margin: 1.2rem 0 0.2rem; }
fieldset { margin: 1rem 0; padding: 0.5rem 1rem; }
legend { font-weight: 600; }
fieldset label, label.row { display: block; padding: 0.25rem 0; }
.row { margin: 0.6rem 0; }
.row > label { display: block; }
select, input[type="number"], input[type="text"], button { font: inherit; padding: 0.3rem 0.5rem; }
select, input[type="text"] { max-width: 100%; }
button { margin: 0.4rem 0.6rem 0.4rem 0; }
:focus-visible { outline: 3px solid Highlight; outline-offset: 2px; }
.note { margin: 0.4rem 0; }
#status { font-weight: 600; min-height: 1.6rem; margin: 1rem 0; }
.buttons { margin-top: 2rem; border-top: 2px solid currentColor; padding-top: 1rem; }
`

// The page's own script. It reads the fields, checks the numbers, and sends
// the answer to the address the page came from, which carries the one-time
// code. DEFAULTS, EVENTS and SECTION are set just before it.
const SCRIPT = `
var form = document.getElementById('form');
var status = document.getElementById('status');
var base = location.pathname.replace(/\\/$/, '');
var isDone = false;

function el(id) { return document.getElementById(id); }
function say(text) { status.textContent = ''; setTimeout(function () { status.textContent = text; }, 50); }
function post(path, body) {
  return fetch(base + '/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), keepalive: true });
}
function radio(name) { return form.elements[name].value; }
function setRadio(name, value) { form.elements[name].value = value; }

// A whole number in range, or null after saying what is wrong and moving to the field.
function whole(id, name, low, high) {
  var field = el(id);
  var text = field.value.trim();
  var value = Number(text);
  if (text === '' || !Number.isInteger(value) || value < low || value > high) {
    say(name + ' must be a whole number from ' + low + ' to ' + high + '.');
    field.focus();
    field.select();
    return null;
  }
  return value;
}

function collect() {
  var rate = whole('rate', 'Rate', -10, 10);
  if (rate === null) return null;
  var volume = whole('volume', 'Volume', 0, 100);
  if (volume === null) return null;
  var context = whole('context', 'Unchanged lines around each change', 0, 5);
  if (context === null) return null;
  var edgeVoice = el('edgeVoice').value.trim();
  if (!/^[A-Za-z0-9-]{3,80}$/.test(edgeVoice)) {
    say('The Edge voice name may only have letters, digits and hyphens, such as en-US-AriaNeural.');
    el('edgeVoice').focus();
    return null;
  }
  var events = {};
  EVENTS.forEach(function (event) {
    events[event] = { isOn: el('sound-' + event + '-on').checked, pick: el('sound-' + event + '-pick').value };
  });
  return {
    level: radio('level'),
    engine: radio('engine'),
    voice: el('voice').value === '' ? null : el('voice').value,
    rate: rate,
    volume: volume,
    edge: radio('edge'),
    edgeVoice: edgeVoice,
    updates: radio('updates'),
    clean: radio('clean'),
    sounds: el('sounds-on').checked,
    soundEvents: events,
    changes: {
      editor: el('editor').value,
      view: radio('view'),
      context: context,
      isAuto: el('isAuto').checked,
      isPreview: el('isPreview').checked,
      isSummaryOnly: el('isSummaryOnly').checked
    },
    prompts: el('prompts').checked
  };
}

function setValue(id, value) {
  var field = el(id);
  var has = field.tagName !== 'SELECT' || Array.prototype.some.call(field.options, function (o) { return o.value === value; });
  if (has) field.value = value;
}

function fill(s) {
  setRadio('level', s.level);
  setRadio('engine', s.engine);
  setValue('voice', s.voice === null ? '' : s.voice);
  el('rate').value = s.rate;
  el('volume').value = s.volume;
  setRadio('edge', s.edge);
  setValue('edgeVoice', s.edgeVoice);
  setRadio('updates', s.updates);
  setRadio('clean', s.clean);
  el('sounds-on').checked = s.sounds;
  EVENTS.forEach(function (event) {
    el('sound-' + event + '-on').checked = s.soundEvents[event].isOn;
    setValue('sound-' + event + '-pick', s.soundEvents[event].pick);
  });
  setValue('editor', s.changes.editor);
  setRadio('view', s.changes.view);
  el('context').value = s.changes.context;
  el('isAuto').checked = s.changes.isAuto;
  el('isPreview').checked = s.changes.isPreview;
  el('isSummaryOnly').checked = s.changes.isSummaryOnly;
  el('prompts').checked = s.prompts;
}

var GONE = 'This window can no longer reach Claude Code, so nothing was saved. Close it, and type /blind in Claude Code to open the settings again.';

function finish(text) {
  isDone = true;
  say(text);
  window.close();
  setTimeout(function () { say(text + ' You can close this window now.'); }, 1500);
}

form.addEventListener('submit', function (e) {
  e.preventDefault();
  if (isDone) return;
  var settings = collect();
  if (settings === null) return;
  post('answer', { settings: settings }).then(function (r) {
    if (!r.ok) throw new Error('refused');
    finish('Saved.');
  }).catch(function () { say(GONE); });
});

function cancel() {
  if (isDone) return;
  post('cancel').catch(function () {});
  finish('Cancelled. Nothing was changed.');
}

el('cancel').addEventListener('click', cancel);
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && !e.defaultPrevented) cancel();
});
window.addEventListener('pagehide', function () {
  if (!isDone) navigator.sendBeacon(base + '/cancel');
});

el('defaults').addEventListener('click', function () {
  fill(DEFAULTS);
  say('Every field is set to its default. Press OK to save them, or Cancel to keep your settings as they were.');
});

function preview(body, text) {
  post('preview', body).then(function (r) {
    if (!r.ok) throw new Error('refused');
    if (text) say(text);
  }).catch(function () { say(GONE); });
}

el('test-voice').addEventListener('click', function () {
  var rate = whole('rate', 'Rate', -10, 10);
  var volume = rate === null ? null : whole('volume', 'Volume', 0, 100);
  if (volume === null) return;
  preview({ kind: 'voice', voice: el('voice').value === '' ? null : el('voice').value, rate: rate, volume: volume });
});
el('test-edge').addEventListener('click', function () {
  var rate = whole('rate', 'Rate', -10, 10);
  var volume = rate === null ? null : whole('volume', 'Volume', 0, 100);
  if (volume === null) return;
  preview({ kind: 'edge', edgeVoice: el('edgeVoice').value.trim(), rate: rate, volume: volume }, 'Asked the Edge voice for a sample. It can take a few seconds.');
});
Array.prototype.forEach.call(document.querySelectorAll('[data-play]'), function (one) {
  one.addEventListener('click', function () {
    var event = one.getAttribute('data-play');
    preview({ kind: 'sound', event: event, pick: el('sound-' + event + '-pick').value });
  });
});

// The address names the heading to start at, which the browser moves to by
// itself. This makes sure of it once the page has settled.
if (SECTION) {
  setTimeout(function () {
    var heading = el('part-' + SECTION);
    if (heading && document.activeElement !== heading) { heading.scrollIntoView(); heading.focus(); }
  }, 300);
}
`

export function formHtml(data: FormData): string {
  const s = data.settings
  const c = s.changes
  const voiceNote = data.voices === null ? '<p class="note">The installed voices could not be listed just now, so only the voice in use is offered. Close this window and open it again in a moment to choose another.</p>' : ''
  const edgeNote = data.edgeNote === '' ? '' : `<p class="note">${esc(data.edgeNote)}</p>`
  const heading = (id: FormSection, text: string) => `<section>\n<h2 id="part-${id}" tabindex="-1">${esc(text)}</h2>`

  const body = [
    `<h1>${esc(FORM_TITLE)}</h1>`,
    `<p>Nothing is saved until you press OK. Cancel, or Escape, closes this window and changes nothing. Each group of settings has a heading. Speaking now with: ${esc(data.engine)}.</p>`,
    '<form id="form" novalidate>',

    heading('speech', 'Speech'),
    radios('level', 'Speech level: how much is spoken', LEVELS, LEVEL_WORDS, s.level),
    radios('engine', 'Speech engine: who speaks', ENGINES, ENGINE_WORDS, s.engine),
    '<p class="note">The voice, rate and volume below apply to the Windows voice and the Edge voice. NVDA uses its own.</p>',
    select('voice', 'Windows voice', voiceOptions(data)),
    voiceNote,
    number('rate', 'Rate, a whole number from -10, slowest, to 10, fastest', s.rate, -10, 10, 1),
    number('volume', 'Volume, a whole number from 0 to 100', s.volume, 0, 100, 10),
    button('test-voice', 'Test the Windows voice with this rate and volume'),
    '</section>',

    heading('edge', 'Edge voice'),
    '<p class="note">An online Microsoft voice. What it speaks is sent to Microsoft, and it needs the edge-tts program.</p>',
    edgeNote,
    radios('edge', 'What the Edge voice speaks', EDGE_MODES, EDGE_WORDS, s.edge),
    edgeVoiceField(data),
    button('test-edge', 'Test the Edge voice with this rate and volume'),
    '</section>',

    heading('updates', 'Task updates'),
    radios('updates', 'What is spoken while Claude works', UPDATE_MODES, UPDATE_WORDS, s.updates),
    '</section>',

    heading('clean', 'Symbol cleaning'),
    radios('clean', 'Symbols and emoji in what is shown', CLEAN_MODES, CLEAN_WORDS, s.clean),
    '</section>',

    heading('sounds', 'Sounds'),
    check('sounds-on', 'Play sounds. Unchecked, no sound below is played', s.sounds),
    ...SOUND_EVENTS.map(event => soundRows(data, event)),
    '</section>',

    heading('changes', 'Change reports'),
    '<p class="note">The report of what Claude changed in your files, opened with /changes.</p>',
    check('isAuto', 'Open the report by itself after each turn that changes files', c.isAuto),
    check('isPreview', 'Open the change before you approve an edit', c.isPreview),
    select('editor', 'Editor that opens the report', editorOptions(c.editor)),
    radios('view', 'The report opens as', ['text', 'browser'], { text: 'a text file in the editor', browser: 'a web page with a heading for each file and change' }, c.view),
    number('context', 'Unchanged lines shown around each change, from 0 to 5', c.context, 0, 5, 1),
    check('isSummaryOnly', 'Show only a summary of each edit in the transcript, without its changed lines', c.isSummaryOnly),
    '</section>',

    heading('prompts', 'Permission prompts and questions'),
    check('prompts', "Use Blind Claude's dialog: the question first, then one choice per line, spoken as you move. Unchecked, Claude Code's own prompts are used", s.prompts),
    '</section>',

    '<div id="status" role="status" aria-live="assertive"></div>',
    '<div class="buttons">',
    '<button type="submit" id="ok">OK, save these settings</button>',
    button('cancel', 'Cancel'),
    button('defaults', 'Set every field to its default'),
    '</div>',
    '</form>',
  ].filter(part => part !== '')

  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<title>${esc(FORM_TITLE)}</title>`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<style>${STYLE}</style>`,
    '</head>',
    '<body>',
    '<main>',
    ...body,
    '</main>',
    `<script>\nvar DEFAULTS = ${scriptJson(DEFAULTS)};\nvar EVENTS = ${scriptJson(SOUND_EVENTS)};\nvar SECTION = ${scriptJson(data.section)};\n(function () {${SCRIPT}})();\n</script>`,
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

const PLAIN_KEYS = ['level', 'engine', 'voice', 'rate', 'volume', 'edge', 'edgeVoice', 'updates', 'clean', 'sounds', 'prompts'] as const

// What the form's answer changes: only the fields that differ from the
// settings the form was showing, so a setting changed by a slash command
// while the window was open is not put back. The sound and change report
// settings are laid over the ones in use `now`.
export function formChange(shown: Settings, answer: unknown, now: Settings): Partial<Settings> {
  const raw = typeof answer === 'object' && answer !== null ? (answer as Record<string, unknown>) : {}
  const got = sanitize(raw.voice === '' ? { ...raw, voice: null } : raw)
  const change: Record<string, unknown> = {}
  for (const key of PLAIN_KEYS) {
    if (key in got && got[key] !== shown[key]) change[key] = got[key]
  }
  if (got.soundEvents) {
    const events = { ...now.soundEvents }
    let isChanged = false
    for (const event of SOUND_EVENTS) {
      const was = shown.soundEvents[event]
      const one = got.soundEvents[event]
      const diff: Partial<SoundChoice> = {}
      if (one.isOn !== was.isOn) diff.isOn = one.isOn
      if (one.pick.toLowerCase() !== was.pick.toLowerCase()) diff.pick = one.pick
      if (Object.keys(diff).length === 0) continue
      events[event] = { ...events[event], ...diff }
      isChanged = true
    }
    if (isChanged) change.soundEvents = events
  }
  if (got.changes) {
    const diff: Record<string, unknown> = {}
    for (const key of Object.keys(shown.changes) as (keyof ChangeSettings)[]) {
      if (got.changes[key] !== shown.changes[key]) diff[key] = got.changes[key]
    }
    if (Object.keys(diff).length > 0) change.changes = { ...now.changes, ...diff }
  }

  return change as Partial<Settings>
}

function onOff(isOn: boolean): string {
  return isOn ? 'on' : 'off'
}

// One short sentence for each setting `change` makes different from `before`.
export function changeWords(before: Settings, change: Partial<Settings>): string[] {
  const words: string[] = []
  const differs = <K extends keyof Settings>(key: K): boolean => key in change && change[key] !== before[key]
  if (differs('level')) words.push(`Speech level ${change.level}.`)
  if (differs('engine')) words.push(`Speech engine ${change.engine}.`)
  if (differs('voice')) words.push(`Voice ${change.voice ?? 'system default'}.`)
  if (differs('rate')) words.push(`Rate ${change.rate}.`)
  if (differs('volume')) words.push(`Volume ${change.volume}.`)
  if (differs('edge')) words.push(`Edge voice ${change.edge}.`)
  if (differs('edgeVoice')) words.push(`Edge voice name ${change.edgeVoice}.`)
  if (differs('updates')) words.push(`Task updates ${change.updates}.`)
  if (differs('clean')) words.push(`Symbol cleaning ${change.clean}.`)
  if (differs('sounds')) words.push(`All sounds ${onOff(change.sounds === true)}.`)
  if (change.soundEvents) {
    for (const event of SOUND_EVENTS) {
      const was = before.soundEvents[event]
      const one = change.soundEvents[event]
      if (one.isOn !== was.isOn) words.push(`${EVENT_NAMES[event]} sound ${onOff(one.isOn)}.`)
      if (one.pick !== was.pick) words.push(`${EVENT_NAMES[event]} sound plays ${one.pick === 'random' ? 'a random sound' : one.pick}.`)
    }
  }
  if (change.changes) {
    const was = before.changes
    const c = change.changes
    if (c.isAuto !== was.isAuto) words.push(`Opening the change report after each turn ${onOff(c.isAuto)}.`)
    if (c.isPreview !== was.isPreview) words.push(`Opening the change before you approve an edit ${onOff(c.isPreview)}.`)
    if (c.editor !== was.editor) words.push(`Change report editor ${editorName(c.editor)}.`)
    if (c.view !== was.view) words.push(`Change reports open as ${c.view === 'browser' ? 'a web page' : 'text'}.`)
    if (c.context !== was.context) words.push(`${c.context} unchanged lines around each change.`)
    if (c.isSummaryOnly !== was.isSummaryOnly) words.push(c.isSummaryOnly ? 'Edits in the transcript show a summary only.' : 'Edits in the transcript list their changed lines.')
  }
  if (differs('prompts')) words.push(change.prompts ? "Prompts use Blind Claude's dialog." : "Prompts use Claude Code's own.")

  return words
}

export const NOTHING_CHANGED = 'Settings window closed. Nothing was changed.'

export function savedText(words: readonly string[]): string {
  return words.length === 0 ? NOTHING_CHANGED : `Settings saved. ${words.join(' ')}`
}

// Something the page asks to hear before anything is saved.
export type Preview =
  | { kind: 'voice'; voice: string | null; rate: number; volume: number }
  | { kind: 'edge'; edgeVoice: string; rate: number; volume: number }
  | { kind: 'sound'; event: SoundEvent; pick: string }

function parsePreview(value: unknown): Preview | null {
  if (typeof value !== 'object' || value === null) return null
  const v = value as Record<string, unknown>
  if (v.kind === 'sound') return typeof v.event === 'string' && isSoundEvent(v.event) && typeof v.pick === 'string' && v.pick !== '' ? { kind: 'sound', event: v.event, pick: v.pick } : null
  if (typeof v.rate !== 'number' || typeof v.volume !== 'number' || !Number.isFinite(v.rate) || !Number.isFinite(v.volume)) return null
  const rate = clamp(v.rate, -10, 10)
  const volume = clamp(v.volume, 0, 100)
  if (v.kind === 'voice') return typeof v.voice === 'string' || v.voice === null ? { kind: 'voice', voice: v.voice === '' ? null : v.voice, rate, volume } : null
  if (v.kind === 'edge') return isEdgeVoiceName(v.edgeVoice) ? { kind: 'edge', edgeVoice: v.edgeVoice, rate, volume } : null

  return null
}

// One line settings-form.ps1 printed. "open": the window is up, as an app
// window of its own or a tab in the default browser.
export type FormLine =
  | { kind: 'open'; isApp: boolean }
  | { kind: 'preview'; preview: Preview }
  | { kind: 'answer'; settings: unknown }
  | { kind: 'cancel' }
  | { kind: 'timeout' }
  | { kind: 'error'; text: string }

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export function parseFormLine(line: string): FormLine | null {
  const space = line.indexOf(' ')
  const head = space < 0 ? line : line.slice(0, space)
  const rest = space < 0 ? '' : line.slice(space + 1).trim()
  if (head === 'OPEN') return { kind: 'open', isApp: rest === 'app' }
  if (head === 'CANCEL') return { kind: 'cancel' }
  if (head === 'TIMEOUT') return { kind: 'timeout' }
  if (head === 'ERROR') return { kind: 'error', text: rest }
  if (head === 'PREVIEW') {
    const preview = parsePreview(parseJson(rest))
    return preview === null ? null : { kind: 'preview', preview }
  }
  if (head === 'ANSWER') {
    const value = parseJson(rest)
    const settings = typeof value === 'object' && value !== null ? (value as Record<string, unknown>).settings : null
    return typeof settings === 'object' && settings !== null ? { kind: 'answer', settings } : { kind: 'error', text: 'the settings window sent an answer that could not be read' }
  }

  return null
}
