import { expect, test } from 'claude-code/testing'

import {
  MAX_SERVER_STARTS,
  SERVER_START_WINDOW_MS,
  describeExit,
  describeToolCall,
  mayStartServer,
  findVoice,
  formatDuration,
  notificationKind,
  parseVoices,
  sameLanguage,
  shortUpdate,
  speaksNotes,
  speaksSummaries,
  speechChunks,
  thoughtText,
  usesEdge,
  speaksToolCall,
  spoolName,
} from './speech'

test('describes tool calls in plain words', () => {
  expect(describeToolCall('Read', { file_path: 'C:\\proj\\src\\clean.ts' })).toBe('Reading clean.ts')
  expect(describeToolCall('Edit', { file_path: '/home/me/app.ts' })).toBe('Editing app.ts')
  expect(describeToolCall('Bash', { command: 'npm test', description: 'Run the tests' })).toBe('Running command: Run the tests')
  expect(describeToolCall('PowerShell', { command: 'Get-ChildItem' })).toBe('Running command: Get-ChildItem')
  expect(describeToolCall('WebFetch', { url: 'https://www.example.com/a/b' })).toBe('Fetching example.com')
  expect(describeToolCall('mcp__github__create_issue', {})).toBe('Using create issue from github')
})

test('most level only announces tools that do something', () => {
  expect(speaksToolCall('most', 'Edit')).toBe(true)
  expect(speaksToolCall('most', 'Read')).toBe(false)
  expect(speaksToolCall('all', 'Read')).toBe(true)
  expect(speaksToolCall('some', 'Edit')).toBe(false)
})

test('spool names sort in send order', () => {
  const names = [spoolName(1000, 2), spoolName(1000, 10), spoolName(999, 50)]
  expect([...names].sort()).toEqual([spoolName(999, 50), spoolName(1000, 2), spoolName(1000, 10)])
})

const VOICES = parseVoices(
  '[{"name":"NVDA Sapi","culture":"English","gender":"Male","current":true},' +
    '{"name":"Microsoft David Desktop","culture":"English (United States)","gender":"Male","current":false},' +
    '{"name":"Microsoft Zira Desktop","culture":"English (United States)","gender":"Female","current":false}]',
)

test('parses the voice list, including a single voice', () => {
  expect(VOICES).toHaveLength(3)
  expect(parseVoices('{"name":"Solo","culture":"","gender":"","current":true}')).toHaveLength(1)
  expect(parseVoices('not json')).toEqual([])
})

test('finds voices by number or name', () => {
  expect(findVoice(VOICES, '3').map(v => v.name)).toEqual(['Microsoft Zira Desktop'])
  expect(findVoice(VOICES, 'zira').map(v => v.name)).toEqual(['Microsoft Zira Desktop'])
  expect(findVoice(VOICES, 'microsoft')).toHaveLength(2)
  expect(findVoice(VOICES, '9')).toEqual([])
})


test('formats durations in words', () => {
  expect(formatDuration(1000)).toBe('1 second')
  expect(formatDuration(45_000)).toBe('45 seconds')
  expect(formatDuration(60_000)).toBe('1 minute')
  expect(formatDuration(125_000)).toBe('2 minutes 5 seconds')
})

test('limits how often the speech server is started', () => {
  const now = 10 * SERVER_START_WINDOW_MS
  expect(mayStartServer([], now)).toBe(true)
  const recent = Array.from({ length: MAX_SERVER_STARTS }, (_, i) => now - i * 1000)
  expect(mayStartServer(recent, now)).toBe(false)
  const old = recent.map(at => at - SERVER_START_WINDOW_MS)
  expect(mayStartServer(old, now)).toBe(true)
})

test('says why the speech server ended', () => {
  expect(describeExit(0, 'Claude Code closed', '')).toBe('Claude Code closed')
  expect(describeExit(1, '', 'first\nAccess denied\n')).toBe('Access denied')
  expect(describeExit(0, '', '')).toBe('it exited without saying why')
  expect(describeExit(1, '', '')).toContain('code 1')
  expect(describeExit(null, '', '')).toBe('it was ended from outside')
})

test('only notifications that wait for the person sound the attention cue', () => {
  for (const type of ['permission_prompt', 'worker_permission_prompt', 'elicitation_dialog', 'elicitation_url_dialog', 'agent_needs_input']) {
    expect(notificationKind(type)).toBe('wait')
  }
  for (const type of ['idle_prompt', 'auth_success', 'elicitation_complete', 'elicitation_response', 'computer_use_enter', 'computer_use_exit']) {
    expect(notificationKind(type)).toBe('quiet')
  }
  for (const type of ['agent_completed', 'push_notification', 'model_refusal_fallback', 'quota_auto_resume_fired', 'auth_storage_failure', 'plugin_notification', 'something_new']) {
    expect(notificationKind(type)).toBe('say')
  }
})

test('the Edge voice speaks the extras, everything, or nothing', () => {
  expect(usesEdge('off', 'extra')).toBe(false)
  expect(usesEdge('off', 'always')).toBe(true)
  expect(usesEdge('extras', 'extra')).toBe(true)
  expect(usesEdge('extras', undefined)).toBe(false)
  expect(usesEdge('all', undefined)).toBe(true)
})

test('task updates follow their setting and the speech level', () => {
  expect(speaksSummaries('some', 'off')).toBe(false)
  expect(speaksSummaries('some', 'summaries')).toBe(true)
  expect(speaksSummaries('none', 'notes')).toBe(false)
  expect(speaksNotes('some', 'notes')).toBe(true)
  expect(speaksNotes('some', 'summaries')).toBe(false)
  // "most" and "all" speak the same text already, as the reply.
  expect(speaksNotes('most', 'notes')).toBe(false)
})

test('only thinking that has text is a task update', () => {
  expect(thoughtText([{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: 'Hello' }])).toBe('')
  expect(thoughtText([{ type: 'thinking', thinking: ' Running the tests now. ' }, { type: 'tool_use', name: 'Bash' }])).toBe('Running the tests now.')
})

test('a task update is cut to whole sentences', () => {
  expect(shortUpdate('Running the tests now.')).toBe('Running the tests now.')
  expect(shortUpdate('One is done. Two comes next. Three is far away.', 30)).toBe('One is done. Two comes next.')
  expect(shortUpdate('Edited clean.ts, line 40. Next is menu.ts.', 26)).toBe('Edited clean.ts, line 40.')
  expect(shortUpdate('a very long sentence that never ends at all', 20)).toBe('a very long.')
})

test('speech for the Edge voice starts with one sentence', () => {
  expect(speechChunks('First. Second. Third.')).toEqual(['First.', 'Second. Third.'])
  expect(speechChunks('First. Second. Third.', 8)).toEqual(['First.', 'Second.', 'Third.'])
  expect(speechChunks('Only one')).toEqual(['Only one'])
  expect(speechChunks('  ')).toEqual([])
})

test('the Edge voice list is kept to one language', () => {
  const voices = [
    { name: 'de-DE-KatjaNeural', culture: 'de-DE', gender: 'Female', current: false },
    { name: 'en-GB-RyanNeural', culture: 'en-GB', gender: 'Male', current: false },
  ]
  expect(sameLanguage(voices, 'en-US-AriaNeural').map(v => v.name)).toEqual(['en-GB-RyanNeural'])
})
