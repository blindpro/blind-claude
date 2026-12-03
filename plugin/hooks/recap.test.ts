import { expect, test } from 'claude-code/testing'

import { lastTurnOf, recapText } from './recap'
import type { RecapMessage, RecapToolUse } from './recap'

const ok = (tool: string, input: Record<string, unknown>): RecapToolUse => ({ tool, input, text: 'ok' })
const bad = (tool: string, input: Record<string, unknown>): RecapToolUse => ({ tool, input, text: 'Exit code 1', isError: true })
const said = (text: string, toolUses: RecapToolUse[] = []): RecapMessage => ({ role: 'assistant', text, toolUses })

const turn: RecapMessage[] = [
  said('Let me look.', [ok('Read', { file_path: 'C:/p/a.ts' }), ok('Read', { file_path: 'C:/p/b.ts' }), ok('Read', { file_path: 'C:/p/a.ts' })]),
  said('', [ok('Grep', { pattern: 'speak' }), ok('Glob', { pattern: '*.ts' })]),
  said('', [ok('Edit', { file_path: 'C:/p/a.ts' }), ok('TodoWrite', {})]),
  said('Testing now.', [bad('Bash', { command: 'npm test', description: 'Run the tests' }), ok('Bash', { command: 'git status' })]),
  said('All done, the tests pass now.'),
]

test('the summary groups the turn by kind of work', () => {
  const text = recapText(turn, { isRunning: false, durationMs: 75_000, isFull: false })
  expect(text).toBe(
    [
      'In the last turn, which took 1 minute 15 seconds:',
      'Read 2 files: a.ts and b.ts.',
      'Searched the code 2 times.',
      'Ran 2 commands. 1 failed: Run the tests.',
      'Changed 1 file: a.ts. Type /changes to read the changes.',
      'Its reply was 6 words. Type /speak repeat to hear it.',
    ].join('\n'),
  )
})

test('full mode lists each step in order, with what Claude said between them', () => {
  const text = recapText(turn, { isRunning: false, isFull: true })
  expect(text.split('\n')).toEqual([
    'In the last turn:',
    '1. Claude said: Let me look.',
    '2. Read a.ts.',
    '3. Read b.ts.',
    '4. Read a.ts.',
    '5. Searched for speak.',
    '6. Looked for files matching *.ts.',
    '7. Edited a.ts.',
    '8. Claude said: Testing now.',
    '9. Ran command: Run the tests. It failed.',
    '10. Ran command: git status.',
    'Its reply was 6 words. Type /speak repeat to hear it.',
  ])
})

test('a running turn says so, and counts refused and unfinished calls', () => {
  const refused: RecapToolUse = { tool: 'Bash', input: { command: 'rm x' }, isError: true, text: "The user doesn't want to proceed with this tool use." }
  const running: RecapToolUse = { tool: 'Bash', input: { command: 'npm run build' } }
  const text = recapText([said('', [refused, running])], { isRunning: true, durationMs: 20_000, isFull: false })
  expect(text).toBe(['So far this turn, 20 seconds in:', 'You refused 1 tool call.', '1 tool call is still running.'].join('\n'))
})

test('a turn with no tools says so', () => {
  expect(recapText([said('Hello there.')], { isRunning: false, isFull: false })).toBe(
    ['In the last turn:', 'Claude used no tools.', 'Its reply was 2 words. Type /speak repeat to hear it.'].join('\n'),
  )
})

test('other tools are named, MCP tools in words', () => {
  const text = recapText([said('', [ok('Skill', { skill: 'genny' }), ok('mcp__sound_explorer__sound_search', {}), ok('WebSearch', { query: 'x' })])], {
    isRunning: false,
    isFull: false,
  })
  expect(text).toContain('Looked something up on the web once.')
  expect(text).toContain('Also used skill genny and sound search from sound explorer.')
})

test('without a mark, the turn is everything after the last typed message', () => {
  const messages = [
    { role: 'user' as const, text: 'First', toolUses: [] },
    said('Old answer.'),
    { role: 'user' as const, text: 'Second', toolUses: [] },
    said('', [ok('Read', { file_path: 'x.ts' })]),
    { role: 'user' as const, text: '', toolUses: [], toolResults: [{}] },
    said('New answer.'),
  ]
  expect(lastTurnOf(messages).map(m => m.text)).toEqual(['', '', 'New answer.'])
})
