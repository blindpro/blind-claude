# Commands and settings

Every Blind Claude slash command and setting in one place. All settings are saved between sessions.

## The settings window

Type `/blind` to open the settings window. It is a web page with every setting on it at once, each already showing the value in use. It opens in a plain window of its own, with no tabs or address bar, and Claude Code carries on working behind it.

1. Nothing is saved while you move around the page. The OK button, or Enter in a field, saves everything in one go. Cancel, or Escape, closes the window and changes nothing. Closing the window any other way also changes nothing.
2. Each group of settings has a heading, so H in your screen reader's browse mode jumps between them: Speech, Edge voice, Task updates, Symbol cleaning, Sounds, Change reports, and Permission prompts and questions. Each sound event has a smaller heading under Sounds.
3. Choices that need explaining are radio buttons, with the explanation in each label. Voices, sounds and the editor are combo boxes. Rate, volume and the unchanged lines around a change are number fields. The rest are check boxes.
4. "Test the Windows voice" and "Test the Edge voice" speak a sample with the voice, rate and volume on the page, and "Hear the done sound" and its like play the sound chosen there. Neither saves anything.
5. "Set every field to its default" fills the page with the defaults. They are saved only if you then press OK.
6. A number that is out of range is not saved: the page says what is wrong and moves to the field.
7. When the window closes, the terminal says and prints what was saved, such as "Settings saved. Rate 2. Task updates summaries."
8. Only the fields you changed are saved, so a setting changed by a slash command while the window was open is kept.
9. `/speak`, `/voices`, `/rate`, `/volume`, `/clean`, `/sounds`, `/speak edge`, `/speak updates`, `/changes settings` and `/blind prompts`, each typed on its own, open the window at their heading.
10. One window is open at a time. It closes by itself after 30 minutes, with nothing changed.

How it works: the page cannot hand its answer back from a file, so the mod serves it from a small web server on your own computer, which nothing else on the network can reach. It listens on 127.0.0.1 only, on a port picked at random, under a one-time code without which every request is refused, and it stops with your answer. What comes back is checked the same way saved settings are, so a value that makes no sense is never saved.

The window is Microsoft Edge in its app mode. Where Edge is not installed, the page opens as a tab in your default browser, which you close yourself after OK or Cancel. Off Windows, or where the window cannot be shown, `/blind` opens the numbered menu below instead.

## The settings menu

Type `/blind menu` to open the settings as a numbered menu in the terminal. It is printed and spoken as a numbered list, one setting per line with its current value:

1. Speech level.
2. Speech engine.
3. Voice.
4. Rate.
5. Volume.
6. Symbol cleaning.
7. Sounds.
8. Changes.
9. Permission prompts and questions.
10. Edge voice.
11. Task updates while Claude works.
12. Reset all settings to defaults.

Type a number and press Enter to open that setting. Its choices are listed the same way, with the one in use marked as current. For example, symbol cleaning lists 1 on, 2 off and 3 words. Type the number of a choice and press Enter: the setting is saved, the change is confirmed, and you are back at the main menu.

How each part behaves:

1. Speech level, speech engine, voice and symbol cleaning: choosing returns you to the main menu. The speech engine lists 1 auto, 2 nvda and 3 windows. The system default voice is listed last, so the voice numbers match the ones `/voices` uses.
2. Rate and volume: 1 is faster or louder, 2 is slower or quieter, and 3 goes back to normal. These stay open after each choice so you can press 1 several times and hear the change each time. Rate moves one step, volume ten.
3. Sounds: 1 turns all sounds on or off. 2 to 7 open the done, start, attention, error, agentstart and agentdone events. Each event lists on, off, a random sound each time, and then every sound file for that event. Choosing a file plays it and makes it the sound for that event. Adding and removing your own sounds still uses the `/sounds add` and `/sounds remove` commands.
4. Changes: 1 opens the change report for the last turn. 2 to 7 change how reports work: opening after each turn, opening before you approve an edit, the editor, text or web page, how many unchanged lines show around a change, and what edits show in the transcript. Each choice stays on this screen so you can change several.
5. Permission prompts and questions: 1 uses Blind Claude's dialog, 2 uses Claude Code's own.
6. Edge voice: 1 off, 2 extras and 3 all return you to the main menu. 4 opens the list of Edge voices in the language of the one in use; choosing one returns you to the Edge voice screen.
7. Task updates: 1 off, 2 summaries, 3 notes.
8. Reset asks first: 1 resets, 2 leaves everything as it is.

Moving around:

1. 0 goes back one level. At the main menu, 0 closes the menu.
2. While the menu is open, a number you type is taken by the menu and never sent to Claude.
3. Anything else you type closes the menu and goes to Claude as usual, so you can always just carry on.
4. Where the settings window cannot be shown, `/speak`, `/voices`, `/rate`, `/volume`, `/clean` and `/sounds`, each typed on its own, open their part of the menu directly. 0 from there goes to the main menu.

Menus are spoken unless the speech level is none.

## Commands

The commands below still work with words after them, for when you already know what you want.

### While Claude is working

Every Blind Claude command, and `/usage` and `/context`, works while Claude is in the middle of a turn. The answer is then written into the transcript as notice lines, which Claude never reads, so Claude is not interrupted by it and does not reply to it. Typing a slash command also leaves any speech playing, where a new message stops it.

### Overview

1. `/blind`: open the settings window. `/blindclaude` and `/blind-claude` do the same. `/blind menu`: the numbered menu in the terminal instead.
2. `/blind status`: print and speak a summary of all current settings, including which speech engine is in use.
3. `/blind help`: list every command with a one line description.
4. `/blind reset`: put every setting back to its default.
5. `/blind restart`: start the Windows speech server again. Rarely needed, since it restarts by itself; use it after the transcript says speech is off because the server kept stopping.

### Speech

1. `/speak`: open the settings window at Speech.
2. `/speak all`, `/speak most`, `/speak some`, `/speak none`: set the speech level.
3. `/speak stop`: stop speaking and clear the queue.
4. `/speak repeat`: say the last spoken reply again.
5. `/speak auto`: speak through NVDA while it is running, and with the Windows voice otherwise. Default.
6. `/speak nvda`: speak only through NVDA. Nothing is spoken while NVDA is not running.
7. `/speak windows`: speak only with the Windows voice, as before.
8. `/speak edge`: open the settings window at Edge voice. `/speak edge off`, `/speak edge extras`, `/speak edge all`: what the online Edge voice speaks. Extras is task updates, the `/progress` answer and answers to queued messages.
9. `/speak edge voice`: list the Edge voices in the language of the one in use. `/speak edge voice` and a name or part of one, such as `/speak edge voice ryan`: choose one, in any language.
10. `/speak updates`: open the settings window at Task updates. `/speak updates off`, `/speak updates summaries`, `/speak updates notes`: hear what Claude is starting on while it works.
11. `/speak pause` and `/speak resume`: planned, not built yet.

### Plain built in commands

Claude Code draws `/usage` and `/context` as panels of bars, grids and symbols. While symbol cleaning is on, Blind Claude answers both in plain sentences instead:

1. `/usage`: each plan limit with the percent used and when it resets, what the session has cost, and how full the context is.
2. `/context`: how full the context is, then one line per part of it, such as the system prompt and messages, with tokens and percent.

With `/clean off`, both show Claude Code's own panels again.

### Voice

1. `/voices`: open the settings window at Speech, where the Windows voice combo box lists the installed voices.
2. `/voices` followed by a number or name: choose a voice.
3. `/voices test` followed by a number or name: hear a sample without choosing it.
4. `/voices default`: use the system default voice.
5. `/rate` on its own opens the settings window at Speech. Followed by a number from minus 10 to 10, or `/rate faster`, or `/rate slower`: set the speed.
6. `/volume` on its own opens the settings window at Speech. Followed by a number from 0 to 100: set the volume.

### Changes

1. `/changes`: open what Claude changed in the last turn that changed files, in Notepad++ or Notepad. With no recorded edits, it shows changes since the last commit from git.
2. `/changes session`, `/changes 2`, `/changes open 2`, `/changes git` and `/changes preview`: the whole session, one file, the file itself, everything since the last commit, and the edit waiting for permission.
3. `/changes auto`, `/changes before`, `/changes editor`, `/changes view`, `/changes context` and `/changes rows`: how reports open and what they show.
4. `/changes help` lists them all. The accessible diffs document explains each one.

### Copying a reply

1. `/copyreply`: copy Claude's last reply to the clipboard, with symbols cleaned the way the screen shows it. Blind Claude says how many words were copied.
2. `/copyreply raw`: copy the reply exactly as Claude wrote it, markdown and all.
3. Typed while Claude is working, it copies the reply before the current one.

Claude Code's own `/copy` still works as before.

### How things are going

1. `/progress`: ask Claude how things are going right now. Claude answers in a few sentences: what it is doing and why, what is finished, any problem, and what comes next.
2. Type it while Claude is working. The work is not interrupted, and neither the question nor the answer is added to the conversation.
3. Typed when Claude is not working, it says how the last turn ended.
4. The answer is shown in the transcript and spoken, through NVDA while it is running, at every speech level except "none". With the Edge voice set to extras or all, the Edge voice speaks it.
5. Each use is a small extra request to Claude, so it counts toward your usage.
6. If Claude cannot be asked, for example with no connection, Blind Claude says how long the turn has run and its latest steps instead.

### Permission prompts and questions

1. `/blind prompts on`: permission prompts and Claude's questions in Blind Claude's dialog, with the question first and one choice per line. Default.
2. `/blind prompts off`: use Claude Code's own.
3. The prompts and questions document explains the dialog.

### Output

1. `/clean`: open the settings window at Symbol cleaning.
2. `/clean on`: clean symbols from the display. Default.
3. `/clean off`: show the display unchanged.
4. `/clean words`: clean, but replace emoji with their names.

### Sounds

Sounds mark six events: done, when Claude finishes; start, when Claude starts working; attention, when Claude needs permission or has a question; error, when a turn stops with an error; agentstart, when a subagent starts working; and agentdone, when a subagent finishes.

1. `/sounds`: open the settings window at Sounds.
2. `/sounds status`: an overview of every event, whether it is on, and how many sounds it has.
3. `/sounds help`: list the sound commands.
4. `/sounds on` or `/sounds off`: all sounds on or off. Default on.
5. `/sounds done on` or `/sounds done off`: one event on or off. Works with any event name.
6. `/sounds list done`: list the sounds for an event, numbered.
7. `/sounds play done 2`: play a sound by number or name. Leave out the number to hear the one that would play.
8. `/sounds pick done 2`: always play that sound for the event. `/sounds pick done random` goes back to a random sound each time. Random is the default.
9. `/sounds add done C:\sounds\ding.ogg`: add your own sound. WAV files always work. Other formats, such as OGG, FLAC and MP3, are converted when ffmpeg is installed.
10. `/sounds remove done 6`: remove a sound you added. Built in sounds cannot be removed, but you can turn the event off or pick another sound.
11. `/sounds folder`: say where your own sounds are kept. WAV files dropped into the event folders there are used right away.
12. `/sounds test`: play a done sound.

Your own sounds are kept in your local app data folder, under BlindClaude, sounds, so they survive updates and reinstalls.

### Notifications

1. `/notify on` or `/notify off`: planned, not built yet.

## Settings and defaults

1. Speech level: some.
2. Speech engine: auto, so NVDA speaks whenever it is running.
3. Voice: the system default.
4. Rate: 0, for the Windows voice.
5. Volume: 100, for the Windows voice.
6. Cleaning: on.
7. Sounds: on, for every event, with a random sound each time.
8. Change reports: Notepad++ if installed, else Notepad, as text, 2 unchanged lines around each change, opened when you ask.
9. Permission prompts and questions: Blind Claude's dialog.
10. Edge voice: off. Its voice, once on: en-US-AriaNeural.
11. Task updates: off.
12. Notifications, the working update interval, and the screen reader overlap setting are planned, not built yet.

## Where settings live

1. Settings changed in the settings window, the menu or by slash command are saved in Claude Code's plugin store and apply in every project.
2. Planned: listing the main settings in Claude Code's `/config` menu as well.
