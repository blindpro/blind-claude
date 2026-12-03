// /recap: what Claude did in its last turn, in a few spoken sentences, or
// step by step. Pure text in, text out; register.tsx reads the transcript.

import { fileName, formatDuration } from './speech'
import { wordCount } from './reply'

// One tool call as the transcript keeps it. `text` is the result Claude
// read, absent while the call is still running.
export type RecapToolUse = {
  tool: string
  input: Record<string, unknown>
  text?: string
  isError?: boolean
}

export type RecapMessage = {
  role: 'user' | 'assistant'
  text: string
  toolUses: readonly RecapToolUse[]
}

export type RecapOptions = {
  // The turn is still running, so this is the turn so far.
  isRunning: boolean
  // How long the turn took, or has run so far, when known.
  durationMs?: number
  // Every step in order, rather than the short summary.
  isFull: boolean
}

const READ_TOOLS = new Set(['Read', 'NotebookRead'])
const SEARCH_TOOLS = new Set(['Grep', 'Glob'])
const COMMAND_TOOLS = new Set(['Bash', 'PowerShell'])
const EDIT_TOOLS = new Set(['Edit', 'MultiEdit', 'Write', 'NotebookEdit'])
const WEB_TOOLS = new Set(['WebFetch', 'WebSearch'])
const AGENT_TOOLS = new Set(['Agent', 'Task'])
// Bookkeeping that says nothing about the work itself.
const QUIET_TOOLS = new Set(['TodoWrite', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet', 'ToolSearch'])

// Full mode lists at most this many steps, so a long turn stays listenable.
const MAX_STEPS = 40

function field(input: Record<string, unknown>, key: string): string | undefined {
  const value = input[key]

  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

function short(text: string, max: number): string {
  const one = text.replace(/\s+/g, ' ').trim()

  return one.length > max ? `${one.slice(0, max).trimEnd()}...` : one
}

// "a", "a and b", "a, b and c", "a, b, c and 4 more".
function listOf(items: readonly string[], max = 3): string {
  if (items.length <= 1) return items[0] ?? ''
  if (items.length <= max) return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

  return `${items.slice(0, max).join(', ')} and ${items.length - max} more`
}

function times(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`
}

function unique(items: readonly string[]): string[] {
  return [...new Set(items)]
}

// The person said no to the call at the permission prompt.
export function isRefused(use: RecapToolUse): boolean {
  return use.isError === true && /doesn't want to proceed|was rejected|denied/i.test(use.text ?? '')
}

function isRunningUse(use: RecapToolUse): boolean {
  return use.text === undefined
}

function isFailed(use: RecapToolUse): boolean {
  return use.isError === true && !isRefused(use)
}

function pathOf(use: RecapToolUse): string {
  return fileName(field(use.input, 'file_path') ?? field(use.input, 'notebook_path'))
}

function commandOf(use: RecapToolUse): string {
  return short(field(use.input, 'description') ?? field(use.input, 'command') ?? 'a command', 60)
}

function toolName(tool: string): string {
  const mcp = /^mcp__(.+?)__(.+)$/.exec(tool)

  return mcp ? `${mcp[2]!.replace(/_/g, ' ')} from ${mcp[1]!.replace(/_/g, ' ')}` : tool
}

// The rows of the turn: everything after the person's last typed message,
// for when the turn's start was not marked. A user row with tool results is
// part of the turn, not a new prompt.
export function lastTurnOf(messages: readonly (RecapMessage & { toolResults?: readonly unknown[] })[]): RecapMessage[] {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]!
    const isPrompt = message.role === 'user' && message.text.trim() !== '' && (message.toolResults?.length ?? 0) === 0
    if (isPrompt && messages.slice(i + 1).some(m => m.role === 'assistant')) return messages.slice(i + 1)
  }

  return [...messages]
}

function heading(options: RecapOptions): string {
  const time = options.durationMs === undefined ? '' : formatDuration(options.durationMs)
  if (options.isRunning) return time === '' ? 'So far this turn:' : `So far this turn, ${time} in:`

  return time === '' ? 'In the last turn:' : `In the last turn, which took ${time}:`
}

function finalReply(messages: readonly RecapMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]!
    if (message.role === 'assistant' && message.text.trim() !== '') return message.text.trim()
  }

  return ''
}

function summaryLines(uses: readonly RecapToolUse[]): string[] {
  const lines: string[] = []
  const done = uses.filter(u => !isRunningUse(u) && !isRefused(u))
  const of = (tools: Set<string>) => done.filter(u => tools.has(u.tool))

  const reads = unique(of(READ_TOOLS).map(pathOf))
  if (reads.length > 0) lines.push(`Read ${times(reads.length, 'file', 'files')}: ${listOf(reads)}.`)

  const searches = of(SEARCH_TOOLS).length
  if (searches > 0) lines.push(`Searched the code ${searches === 1 ? 'once' : `${searches} times`}.`)

  const commands = of(COMMAND_TOOLS)
  if (commands.length > 0) {
    const failed = commands.filter(isFailed)
    const ran = `Ran ${times(commands.length, 'command', 'commands')}`
    if (failed.length === 0) lines.push(commands.length === 1 ? `${ran}, and it succeeded.` : `${ran}, and all succeeded.`)
    else if (failed.length === commands.length) lines.push(`${ran}, and ${commands.length === 1 ? 'it' : 'all'} failed: ${listOf(failed.map(commandOf))}.`)
    else lines.push(`${ran}. ${failed.length} failed: ${listOf(failed.map(commandOf))}.`)
  }

  const edits = of(EDIT_TOOLS)
  const changed = unique(edits.filter(u => !isFailed(u)).map(pathOf))
  if (changed.length > 0) lines.push(`Changed ${times(changed.length, 'file', 'files')}: ${listOf(changed)}. Type /changes to read the changes.`)
  const failedEdits = edits.filter(isFailed).length
  if (failedEdits > 0) lines.push(`${times(failedEdits, 'edit', 'edits')} failed.`)

  const web = of(WEB_TOOLS).length
  if (web > 0) lines.push(`Looked something up on the web ${web === 1 ? 'once' : `${web} times`}.`)

  const agents = of(AGENT_TOOLS)
  if (agents.length > 0) {
    const what = agents.map(u => short(field(u.input, 'description') ?? 'a task', 50))
    lines.push(`Started ${times(agents.length, 'helper agent', 'helper agents')}: ${listOf(what)}.`)
  }

  const questions = of(new Set(['AskUserQuestion'])).length
  if (questions > 0) lines.push(`Asked you ${times(questions, 'question', 'questions')}.`)

  const known = [READ_TOOLS, SEARCH_TOOLS, COMMAND_TOOLS, EDIT_TOOLS, WEB_TOOLS, AGENT_TOOLS, QUIET_TOOLS]
  const others = done.filter(u => u.tool !== 'AskUserQuestion' && !known.some(set => set.has(u.tool)))
  if (others.length > 0) {
    const failed = others.filter(isFailed).length
    const names = unique(others.map(u => (u.tool === 'Skill' ? `skill ${field(u.input, 'skill') ?? ''}`.trim() : toolName(u.tool))))
    lines.push(`Also used ${listOf(names, 4)}${failed > 0 ? `, ${failed} of these failed` : ''}.`)
  }

  const refused = uses.filter(isRefused).length
  if (refused > 0) lines.push(`You refused ${times(refused, 'tool call', 'tool calls')}.`)

  const running = uses.filter(isRunningUse).length
  if (running > 0) lines.push(`${times(running, 'tool call is', 'tool calls are')} still running.`)

  return lines
}

// One step, in the past tense, with how it went.
function stepText(use: RecapToolUse): string {
  const outcome = isRunningUse(use) ? ' Still running.' : isRefused(use) ? ' You refused it.' : isFailed(use) ? ' It failed.' : ''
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
      return `Ran command: ${commandOf(use)}.${outcome}`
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

function fullLines(messages: readonly RecapMessage[]): string[] {
  const steps: string[] = []
  for (const message of messages) {
    if (message.role !== 'assistant') continue
    const said = message.text.trim()
    // The final reply is not repeated here; the closing line points to it.
    if (said !== '' && message.toolUses.length > 0) steps.push(`Claude said: ${short(said, 150)}`)
    for (const use of message.toolUses) {
      if (!QUIET_TOOLS.has(use.tool)) steps.push(stepText(use))
    }
  }
  const shown = steps.slice(0, MAX_STEPS).map((step, i) => `${i + 1}. ${step}`)
  if (steps.length > MAX_STEPS) shown.push(`And ${steps.length - MAX_STEPS} more steps.`)

  return shown
}

// What /recap says.
export function recapText(messages: readonly RecapMessage[], options: RecapOptions): string {
  const uses = messages.filter(m => m.role === 'assistant').flatMap(m => m.toolUses)
  const lines = options.isFull ? fullLines(messages) : summaryLines(uses)
  if (lines.length === 0) lines.push(uses.length === 0 ? 'Claude used no tools.' : 'Claude only updated its task list.')
  const reply = finalReply(messages)
  if (!options.isRunning) {
    lines.push(reply === '' ? 'Claude wrote no reply.' : `Its reply was ${wordCount(reply)}. Type /speak repeat to hear it.`)
  }

  return [heading(options), ...lines].join('\n')
}
