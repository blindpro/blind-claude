// /progress: asks Claude how things are going right now. Pure text in, text
// out: the steps of the turn in words, and the question put to Claude;
// register.tsx reads the transcript and does the asking.

import { fileName, formatDuration } from './speech'

// One tool call as the transcript keeps it. `text` is the result Claude
// read, absent while the call is still running.
export type TurnToolUse = {
  tool: string
  input: Record<string, unknown>
  text?: string
  isError?: boolean
}

export type TurnMessage = {
  role: 'user' | 'assistant'
  text: string
  toolUses: readonly TurnToolUse[]
}

export type ProgressOptions = {
  // The turn is still running, so this is the turn so far.
  isRunning: boolean
  // How long the turn took, or has run so far, when known.
  durationMs?: number
}

// Bookkeeping that says nothing about the work itself.
const QUIET_TOOLS = new Set(['TodoWrite', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet', 'ToolSearch'])

// Claude is given at most this many of the latest steps.
const MAX_STEPS = 40
// Without an answer from Claude, this many of the latest steps are read out.
const FALLBACK_STEPS = 3

function field(input: Record<string, unknown>, key: string): string | undefined {
  const value = input[key]

  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

function short(text: string, max: number): string {
  const one = text.replace(/\s+/g, ' ').trim()

  return one.length > max ? `${one.slice(0, max).trimEnd()}...` : one
}

// The person said no to the call at the permission prompt.
function isRefused(use: TurnToolUse): boolean {
  return use.isError === true && /doesn't want to proceed|was rejected|denied/i.test(use.text ?? '')
}

function pathOf(use: TurnToolUse): string {
  return fileName(field(use.input, 'file_path') ?? field(use.input, 'notebook_path'))
}

function toolName(tool: string): string {
  const mcp = /^mcp__(.+?)__(.+)$/.exec(tool)

  return mcp ? `${mcp[2]!.replace(/_/g, ' ')} from ${mcp[1]!.replace(/_/g, ' ')}` : tool
}

// The rows of the turn: everything after the person's last typed message,
// for when the turn's start was not marked. A user row with tool results is
// part of the turn, not a new prompt.
export function lastTurnOf(messages: readonly (TurnMessage & { toolResults?: readonly unknown[] })[]): TurnMessage[] {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]!
    const isPrompt = message.role === 'user' && message.text.trim() !== '' && (message.toolResults?.length ?? 0) === 0
    if (isPrompt && messages.slice(i + 1).some(m => m.role === 'assistant')) return messages.slice(i + 1)
  }

  return [...messages]
}

function heading(options: ProgressOptions): string {
  const time = options.durationMs === undefined ? '' : formatDuration(options.durationMs)
  if (options.isRunning) return time === '' ? 'Claude is working.' : `Claude has been working for ${time}.`

  return time === '' ? 'Claude is not working right now.' : `Claude is not working right now. The last turn took ${time}.`
}

// One step, in the past tense, with how it went.
function stepText(use: TurnToolUse): string {
  const outcome = use.text === undefined ? ' Still running.' : isRefused(use) ? ' You refused it.' : use.isError === true ? ' It failed.' : ''
  const query = (key: string, max: number) => short(field(use.input, key) ?? 'something', max)
  switch (use.tool) {
    case 'Read':
    case 'NotebookRead':
      return `Read ${pathOf(use)}.${outcome}`
    case 'Grep':
      return `Searched for ${query('pattern', 40)}.${outcome}`
    case 'Glob':
      return `Looked for files matching ${query('pattern', 40)}.${outcome}`
    case 'Bash':
    case 'PowerShell':
      return `Ran command: ${short(field(use.input, 'description') ?? field(use.input, 'command') ?? 'a command', 60)}.${outcome}`
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return `Edited ${pathOf(use)}.${outcome}`
    case 'Write':
      return `Wrote ${pathOf(use)}.${outcome}`
    case 'WebSearch':
      return `Searched the web for ${query('query', 60)}.${outcome}`
    case 'WebFetch':
      return `Read a web page.${outcome}`
    case 'Agent':
    case 'Task':
      return `Started a helper agent: ${query('description', 60)}.${outcome}`
    case 'AskUserQuestion':
      return `Asked you a question.${outcome}`
    case 'Skill':
      return `Used skill ${query('skill', 40)}.${outcome}`
    default:
      return `Used ${toolName(use.tool)}.${outcome}`
  }
}

// What the turn has done, one line per step, oldest first.
export function turnSteps(messages: readonly TurnMessage[]): string[] {
  const steps: string[] = []
  for (const message of messages) {
    if (message.role !== 'assistant') continue
    if (message.text.trim() !== '') steps.push(`Claude said: ${short(message.text, 300)}`)
    for (const use of message.toolUses) {
      if (!QUIET_TOOLS.has(use.tool)) steps.push(stepText(use))
    }
  }

  return steps
}

// The question put to Claude. The steps go with it because Claude's own copy
// of the conversation can be a step behind while a turn is running.
export function progressPrompt(messages: readonly TurnMessage[], options: ProgressOptions): string {
  const steps = turnSteps(messages).slice(-MAX_STEPS)

  return [
    'The person you are working for is blind and has asked, on the side, how things are going at the moment. Your answer is read aloud by their screen reader. It does not interrupt or change the work.',
    'The work itself carries on elsewhere, so do not continue it or call any tool here. The steps below are newer than the conversation above: a step marked still running has already started.',
    '',
    `State: ${heading(options)}`,
    steps.length === 0 ? 'No steps have been taken yet.' : `Latest steps, oldest first:\n${steps.join('\n')}`,
    '',
    'Answer straight away, without thinking it over, in two to four short, plain sentences: what is being done right now and why, what is already finished, any problem, and what comes next. If the work has ended, say how it ended.',
    'Say only what the conversation and the steps show; do not guess at results or at how long is left. Use no tools, lists, headings, symbols or code.',
  ].join('\n')
}

// What is said when Claude could not be asked: the facts alone.
export function progressFallback(messages: readonly TurnMessage[], options: ProgressOptions): string {
  const steps = turnSteps(messages).slice(-FALLBACK_STEPS)

  return [heading(options), ...(steps.length === 0 ? [] : ['The latest steps:', ...steps])].join('\n')
}
