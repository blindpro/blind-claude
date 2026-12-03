// Finding Claude's last reply, for /copyreply.

import { cleanForDisplay } from './clean'
import type { CleanMode } from './settings'

export type ReplyMessage = { role: 'user' | 'assistant'; text: string }

// The text of Claude's newest message that has any, or '' when there is none.
export function lastReplyOf(messages: readonly ReplyMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]!
    if (message.role === 'assistant' && message.text.trim() !== '') return message.text.trim()
  }

  return ''
}

// A message the person typed while Claude was working, handed to Claude in
// the middle of the running turn. Claude Code adds it to the conversation as
// a queued_command attachment; background task notifications and messages
// from other sessions come the same way but are not the person's own.
export function isQueuedPrompt(message: { type: string; name?: string }, origin: { kind: string }, agentId?: string): boolean {
  const isPerson = origin.kind === 'composer' || origin.kind === 'bridge'

  return agentId === undefined && isPerson && message.type === 'attachment' && message.name === 'queued_command'
}

// What /copyreply puts on the clipboard: the reply with its symbols cleaned
// the way the screen shows it, or exactly as Claude wrote it.
export function copyText(reply: string, clean: CleanMode, isRaw: boolean): string {
  return isRaw || clean === 'off' ? reply : cleanForDisplay(reply, clean)
}

// "120 words", said after copying so the person knows what they got.
export function wordCount(text: string): string {
  const words = text.split(/\s+/).filter(w => w !== '').length

  return words === 1 ? '1 word' : `${words} words`
}
