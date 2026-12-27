import { expect, test } from 'claude-code/testing'

import { lastTurnOf, progressFallback, progressPrompt, turnSteps } from './progress'
import type { TurnMessage, TurnToolUse } from './progress'

const ok = (tool: string, input: Record<string, unknown>): TurnToolUse => ({ tool, input, text: 'ok' })
const bad = (tool: string, input: Record<string, unknown>): TurnToolUse => ({ tool, input, text: 'Exit code 1', isError: true })
const said = (text: string, toolUses: TurnToolUse[] = []): TurnMessage => ({ role: 'assistant', text, toolUses })

const turn: TurnMessage[] = [
  said('Let me look.', [ok('Read', { file_path: 'C:/p/a.ts' }), ok('TodoWrite', {})]),
  said('', [ok('Edit', { file_path: 'C:/p/a.ts' }), bad('Bash', { command: 'npm test', description: 'Run the tests' })]),
  said('', [{ tool: 'Bash', input: { command: 'npm run build' } }]),
]

test('steps are in order and say what failed, was refused or is still running', () => {
  const refused: TurnToolUse = { tool: 'Write', input: { file_path: 'C:/p/b.ts' }, isError: true, text: "The user doesn't want to proceed with this tool use." }
  expect(turnSteps([...turn, said('', [refused, ok('mcp__sound_explorer__sound_search', {})])])).toEqual([
    'Claude said: Let me look.',
    'Read a.ts.',
    'Edited a.ts.',
    'Ran command: Run the tests. It failed.',
    'Ran command: npm run build. Still running.',
    'Wrote b.ts. You refused it.',
    'Used sound search from sound explorer.',
  ])
})

test('the question to Claude carries how long it has worked and the latest steps', () => {
  const text = progressPrompt(turn, { isRunning: true, durationMs: 75_000 })
  expect(text).toContain('Claude has been working for 1 minute 15 seconds.')
  expect(text).toContain('Ran command: npm run build. Still running.')
})

test('a long turn sends only its newest steps', () => {
  const reads = Array.from({ length: 60 }, (_, i) => ok('Read', { file_path: `C:/p/f${i}.ts` }))
  const text = progressPrompt([said('', reads)], { isRunning: true })
  expect(text).toContain('Read f59.ts.')
  expect(text).not.toContain('Read f19.ts.')
})

test('when Claude cannot be asked, the state and latest steps are said', () => {
  expect(progressFallback(turn, { isRunning: true, durationMs: 20_000 })).toBe(
    ['Claude has been working for 20 seconds.', 'The latest steps:', 'Edited a.ts.', 'Ran command: Run the tests. It failed.', 'Ran command: npm run build. Still running.'].join('\n'),
  )
  expect(progressFallback([], { isRunning: false })).toBe('Claude is not working right now.')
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
