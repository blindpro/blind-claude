# Speech

Blind Claude can read Claude Code's work aloud with text to speech. This document covers how much it says, which engine does the talking, and how to control it.

## Speech levels

There are four levels. Change them with `/speak` followed by the level name. The level is saved between sessions.

### All

Everything that happens is spoken.

1. Every part of Claude's reply, as it arrives.
2. Every tool call, in plain words, such as "Running command: npm test" or "Editing file register.ts".
3. A short summary of each tool result, such as "Command finished, 42 lines of output" or "Command failed with exit code 1". The output itself is not read; it is on screen.
4. Permission requests, in full.
5. Errors and warnings.
6. Status changes, such as "Working" and "Done, took 12 seconds".

Best for: following along closely without reading the screen at all.

### Most

The reply and the important events, without the detail.

1. Every part of Claude's reply, as it arrives.
2. A short note for each tool call, such as "Editing register.ts". Several reads or searches in a row are grouped into one note, such as "Read 4 files".
3. Permission requests, in full.
4. Errors.

Tool results and status changes are not spoken.

Best for: everyday use with speech as the main way of following along.

### Some

Only what you need to act on. This is the default.

1. Claude's final reply, spoken once the turn ends. Text Claude writes between tool calls is not spoken.
2. Claude's answer to a message you sent while it was working. Claude Code hands a queued message to Claude in the middle of the running turn, at the next break between tool calls, so the answer is usually text between tool calls. The first reply text Claude writes after your queued message reaches it is spoken as it arrives. If that text is also the final reply, it is not said twice.
3. Permission requests, in full, since Claude is waiting on you.
4. Errors that stop the turn.

Best for: using a screen reader for detail and speech for the result.

### None

Nothing is spoken. Sound cues still play unless they are turned off separately.

Best for: relying fully on a screen reader.

## Task updates

At the "some" level you hear nothing between sending a message and the final reply. Task updates fill that gap with a short note when Claude moves on to a new piece of work, such as "All tests pass, so I'm committing now". They are off by default. Change them with `/speak updates` followed by one of these, or with item 11 of the `/blind` menu.

1. `off`: no task updates.
2. `summaries`: the short summaries of Claude's thinking. Claude Code does not hand over Claude's full thinking. Most of it arrives with no text at all; now and then it arrives as a summary of one or two sentences, usually as Claude starts on something new. Those summaries are spoken. Some turns have several, some have none.
3. `notes`: the summaries, and what Claude writes between tool calls, such as "Now I'll run the tests". These are far more frequent.

How they behave:

1. Each update is cut to its first few sentences, so it never holds up the reply.
2. Only the main conversation's updates are spoken, not those of helper agents.
3. At the "all" and "most" levels, what Claude writes between tool calls is already spoken as reply text, so notes add nothing there. Summaries are spoken at every level but "none".
4. A permission request or a question from Claude cuts off an update in the Edge voice, since Claude is waiting on you.

## Controlling speech

1. `/speak stop`: stop speaking right now and clear anything queued.
2. `/speak repeat`: say the last spoken reply again.
3. `/speak pause` and `/speak resume`: pause and continue. Only some engines can pause; others will stop instead and say so.
4. Sending a new message stops any speech still playing, so speech never talks over your next request.
5. A keyboard shortcut to stop speech is planned. Whether a mod can bind a key from the prompt is still being checked. If it cannot, `/speak stop` remains the way to stop.

## The speech queue

Speech is spoken in order, one item at a time. To keep it from falling far behind:

1. Permission requests and errors jump to the front of the queue.
2. If the queue holds more than about a minute of speech, older reply text is dropped and Blind Claude says "Skipped ahead".
3. At the "all" level, tool notes that are already out of date are dropped before they are spoken.

## Speech engines

The engine is the program that turns text into sound. On Windows, the speech engine setting picks it:

1. `auto`, the default: NVDA while it is running, and the Windows voice when it is not. The check is made as each thing is spoken, so starting or closing NVDA in the middle of a session just works.
2. `nvda`: only NVDA. Nothing is spoken while NVDA is not running, so you never hear a different voice.
3. `windows`: only the Windows voice.

Change it with `/speak auto`, `/speak nvda` or `/speak windows`, or with item 2 of the `/blind` menu. `/blind status` says which engine is speaking right now.

### Windows: NVDA

Blind Claude speaks through NVDA with the NVDA controller client, the library NV Access publishes for programs that want to talk through NVDA. The speech server loads it and hands NVDA each piece of text. This gives:

1. NVDA's own voice, rate, volume and speech settings. Blind Claude's voice, rate and volume settings do not apply, so change those in NVDA.
2. One voice for everything, so Blind Claude never talks over NVDA in a second voice.
3. Stopping with NVDA's own keys: Control stops speech, as it does for anything NVDA says. `/speak stop` works too.

The library is in the mod's `plugin/lib/nvda` folder, one copy for each processor type, and the speech server picks the one that matches it. It is the official build from NV Access, version 2026.2, under the GNU Lesser General Public License version 2.1. Blind Claude uses only its three oldest functions, checking that NVDA runs, speaking and stopping, so older NVDA versions work too.

Sound cues still play through Windows, not NVDA.

### Windows: the Edge voice

The Edge voice is one of Microsoft's online voices, the ones the Edge browser reads web pages with. It sounds more natural than the Windows voices. It is off by default. Change it with `/speak edge` followed by one of these, or with item 10 of the `/blind` menu.

1. `off`: the Edge voice is not used.
2. `extras`: the Edge voice speaks task updates, the `/progress` answer and answers to messages you queued while Claude worked. Everything else, the reply included, stays with NVDA or the Windows voice. You can then tell an update from the reply by its voice.
3. `all`: the Edge voice speaks everything Blind Claude says, and nothing is sent to NVDA or the Windows voice.

What to know before turning it on:

1. It is an online service. Everything the Edge voice speaks is sent to Microsoft to be made into sound. With `extras` that is the task updates and `/progress` answers; with `all` it is every reply.
2. It needs the edge-tts program, which needs Python. Install it with `pip install edge-tts`. Blind Claude notices within half a minute once it is installed. `/blind status` says whether it was found.
3. It is not an official service for other programs, so Microsoft can change it without notice. If the Edge voice cannot speak, because there is no network, edge-tts is missing or the service changed, the text is spoken by the usual engine instead, and stays there for the next minute before the Edge voice is tried again. The transcript says so once.
4. Speech starts about a second after it is asked for, as the sound is fetched first. Long text is fetched a few sentences at a time, the next piece while the one before plays. This makes `all` slow for menus.
5. NVDA's Control key does not stop it, as it is not NVDA speaking. `/speak stop` and sending a new message do.
6. With `all`, Blind Claude sends nothing to NVDA, but NVDA may still read new text in the terminal by itself. That is NVDA's own reading of the screen. If the two talk over each other, use `extras`, or turn down what NVDA reads in the terminal.

Choosing the voice: `/speak edge voice` lists the Edge voices in the language of the one in use, numbered. `/speak edge voice` and a name or part of one, such as `/speak edge voice ryan`, chooses one in any language and speaks a sample. The default is en-US-AriaNeural. `/rate` and `/volume` apply to the Edge voice as well: each step of rate is ten percent faster or slower, down to half speed and up to double.

When speech for NVDA or the Windows voice arrives while the Edge voice is still speaking, it waits its turn, so the two do not talk over each other. With NVDA there is one limit: NVDA does not say when it has finished, so Edge speech that follows NVDA speech can start before NVDA is done.

### Windows: SAPI through PowerShell

Windows ships with speech voices that can be reached from PowerShell through the `System.Speech` library. Blind Claude runs a small, long running PowerShell process and sends it lines of text to speak. This gives:

1. Every voice installed in Windows speech settings that SAPI can see.
2. Control over rate and volume.
3. The ability to stop speech mid sentence.

Keeping one process running avoids the delay of starting PowerShell for every sentence.

The server is started when the session starts, and again whenever something needs to be said and it is not running, for example after Claude Code reloaded the mod. Anything said while it is starting waits and is spoken once it is ready, rather than being lost. If it stops on its own it is started again straight away, and the reason goes to the debug log. If it stops five times within five minutes, Blind Claude stops trying, says so once in the transcript with the reason, and `/blind restart` tries again.

### Windows: OneCore voices

The newer, more natural Windows voices, the ones listed in Settings under Time and language, Speech, are not always visible to `System.Speech`. A later release will reach them through the Windows Runtime speech API from the same PowerShell process. Until then, Blind Claude lists only the voices SAPI can see, and the voices document explains how to make more voices visible.

### Claude Code's built in speech

Claude Code offers `$.audio.speak`, which uses the platform's own synthesizer. On macOS this is the `say` command. Blind Claude uses it on macOS and Linux. On Windows Claude Code has no synthesizer of its own, so it is no fallback there: Windows speech depends on the PowerShell server. It supports choosing a voice by name but not rate, volume or stopping mid sentence.

### Linux

On Linux, Blind Claude uses `spd-say` from Speech Dispatcher if it is installed, and `espeak-ng` otherwise.

## If speech fails

If no engine works, Blind Claude says so once in the transcript, as plain text, and turns the speech level to "none" for the session. It does not keep retrying. `/blind` shows which engine is in use and why others were skipped.

## Privacy

NVDA, the Windows voices and the macOS and Linux engines run on your own computer, and send no text anywhere to be spoken. The Edge voice is the exception: it is off by default, and while it is on, what it speaks is sent to Microsoft to be made into sound.
