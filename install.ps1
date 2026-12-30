# Installs Blind Claude into Claude Code for the current Windows user.
#
# Run from this folder:   .\install.ps1
# Or double click:        install.cmd
#
# It first gets the latest version with git pull, when this folder is a git
# checkout, so running it again installs and applies any updates. After
# installing, it copies every file of the plugin folder, all sounds included,
# into Claude Code's installed copy, so nothing is left out even when the
# version number has not changed.
# Options:
#   -Quiet    do not speak the result out loud
#   -NoPull   install the code in this folder as it is, without git pull

param(
    [switch]$Quiet,
    [switch]$NoPull
)

$ErrorActionPreference = 'Stop'
$Marketplace = 'blind-claude'
$Plugin = 'blind-claude'
$PluginId = "$Plugin@$Marketplace"
$Root = $PSScriptRoot

function Say([string]$text) {
    Write-Host $text
    if ($Quiet) { return }
    try {
        Add-Type -AssemblyName System.Speech
        $voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
        $voice.Speak($text)
        $voice.Dispose()
    } catch { }
}

function Fail([string]$text) {
    Say "Install failed. $text"
    exit 1
}

# Sets one environment variable in the env block of Claude Code's user
# settings, keeping a copy of the file as it was. Answers whether it
# changed anything.
function Set-ClaudeEnv([string]$name, [string]$value) {
    $path = Join-Path $HOME '.claude\settings.json'
    $settings = [pscustomobject]@{}
    if (Test-Path -LiteralPath $path) {
        $raw = [System.IO.File]::ReadAllText($path)
        if ($raw.Trim() -ne '') { $settings = $raw | ConvertFrom-Json }
    }
    if ($null -eq $settings.env) {
        $settings | Add-Member -NotePropertyName env -NotePropertyValue ([pscustomobject]@{})
    }
    if ($settings.env.$name -eq $value) { return $false }
    if (Test-Path -LiteralPath $path) { Copy-Item -LiteralPath $path -Destination "$path.before-blind-claude" -Force }
    $settings.env | Add-Member -NotePropertyName $name -NotePropertyValue $value -Force
    $json = $settings | ConvertTo-Json -Depth 100
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $path) | Out-Null
    [System.IO.File]::WriteAllText($path, $json, (New-Object System.Text.UTF8Encoding $false))
    return $true
}

# Runs the claude command and returns its output and exit code.
function Invoke-Claude([string[]]$arguments) {
    $output = & claude @arguments 2>&1 | Out-String
    return [pscustomobject]@{ Code = $LASTEXITCODE; Output = $output.Trim() }
}

# Copies every file of the plugin folder that is missing or different into
# the installed copy. Answers how many files it copied.
function Sync-PluginFiles([string]$source, [string]$target) {
    $copied = 0
    $prefix = $source.TrimEnd('\').Length + 1
    foreach ($file in Get-ChildItem -LiteralPath $source -Recurse -File -Force) {
        $relative = $file.FullName.Substring($prefix)
        $dest = Join-Path $target $relative
        if (Test-Path -LiteralPath $dest) {
            $same = (Get-Item -LiteralPath $dest).Length -eq $file.Length -and
                (Get-FileHash -LiteralPath $dest).Hash -eq (Get-FileHash -LiteralPath $file.FullName).Hash
            if ($same) { continue }
        }
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
        Copy-Item -LiteralPath $file.FullName -Destination $dest -Force
        $copied++
    }
    return $copied
}

Write-Host 'Installing Blind Claude.'

Write-Host 'Step 1 of 6: getting the latest version.'
if ($NoPull) {
    Write-Host 'Skipped, as asked.'
} elseif (-not (Test-Path -LiteralPath (Join-Path $Root '.git'))) {
    Write-Host 'This folder is not a git checkout, so it is installed as it is.'
} elseif (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    Write-Host 'Git was not found, so this folder is installed as it is. Install Git to get updates automatically.'
} else {
    $scriptHash = (Get-FileHash -LiteralPath $PSCommandPath).Hash
    # Git writes progress to the error stream, which must not stop the script.
    $ErrorActionPreference = 'Continue'
    $pull = & git -C $Root pull --ff-only 2>&1 | ForEach-Object { "$_" } | Out-String
    $pullCode = $LASTEXITCODE
    $ErrorActionPreference = 'Stop'
    if ($pullCode -ne 0) {
        Write-Host $pull.Trim()
        Write-Host 'Could not get the latest version, so the code already in this folder is installed. The details are above.'
    } else {
        Write-Host $pull.Trim()
        # The update may have changed this installer. Run the new one.
        if ((Get-FileHash -LiteralPath $PSCommandPath).Hash -ne $scriptHash) {
            Write-Host 'The installer itself was updated. Running the new installer.'
            $again = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath, '-NoPull')
            if ($Quiet) { $again += '-Quiet' }
            & powershell.exe @again
            exit $LASTEXITCODE
        }
    }
}

if (-not (Get-Command claude -ErrorAction SilentlyContinue)) {
    Fail 'The claude command was not found. Install Claude Code first, then run this again.'
}
if (-not (Test-Path -LiteralPath (Join-Path $Root 'plugin\.claude-plugin\plugin.json'))) {
    Fail 'Run this script from the Blind Claude folder. The plugin folder was not found next to it.'
}

Write-Host 'Step 2 of 6: checking the mod.'
$check = Invoke-Claude @('plugin', 'validate', (Join-Path $Root 'plugin'))
if ($check.Code -ne 0) {
    Write-Host $check.Output
    Fail 'The mod did not pass the check. The details are above.'
}

Write-Host 'Step 3 of 6: adding this folder as a plugin source.'
$known = Invoke-Claude @('plugin', 'marketplace', 'list')
if ($known.Output -match "(?m)^\s*\S*\s*$([regex]::Escape($Marketplace))\s*$") {
    $added = Invoke-Claude @('plugin', 'marketplace', 'update', $Marketplace)
} else {
    $added = Invoke-Claude @('plugin', 'marketplace', 'add', $Root)
}
if ($added.Code -ne 0) {
    Write-Host $added.Output
    Fail 'Claude Code could not add this folder as a plugin source. The details are above.'
}

Write-Host 'Step 4 of 6: installing the mod.'
$installed = Invoke-Claude @('plugin', 'list')
if ($installed.Output -match [regex]::Escape($PluginId)) {
    $result = Invoke-Claude @('plugin', 'update', $PluginId)
    $verb = 'updated'
} else {
    $result = Invoke-Claude @('plugin', 'install', $PluginId, '--scope', 'user')
    $verb = 'installed'
}
if ($result.Code -ne 0) {
    Write-Host $result.Output
    Fail 'Claude Code could not install the mod. The details are above.'
}

# Claude Code keeps the copy it already has when the version number has not
# changed, so new or changed files, such as added sounds, could be left out.
# Copy anything missing or different, then make sure every sound is there.
Write-Host 'Step 5 of 6: copying all files and sounds into the installed copy.'
$listed = Invoke-Claude @('plugin', 'list', '--json')
$installPath = $null
try {
    $entry = ($listed.Output | ConvertFrom-Json) | Where-Object { $_.id -eq $PluginId } | Select-Object -First 1
    if ($entry) { $installPath = $entry.installPath }
} catch { }
if (-not $installPath -or -not (Test-Path -LiteralPath $installPath)) {
    Fail 'Could not find where Claude Code installed the mod, so the sounds could not be checked.'
}
$source = Join-Path $Root 'plugin'
$copied = Sync-PluginFiles $source $installPath
$sounds = @(Get-ChildItem -LiteralPath (Join-Path $source 'sounds') -Recurse -File -Filter '*.wav')
$missing = @($sounds | Where-Object { -not (Test-Path -LiteralPath (Join-Path $installPath $_.FullName.Substring($source.Length + 1))) })
if ($missing.Count -gt 0) {
    Fail "$($missing.Count) sounds are missing from the installed copy in $installPath."
}
$events = @($sounds | ForEach-Object { $_.Directory.Name } | Sort-Object -Unique)
$fileWord = if ($copied -eq 1) { 'file' } else { 'files' }
Write-Host "Copied $copied $fileWord. All $($sounds.Count) sounds are installed, for these events: $($events -join ', ')."

# Claude Code's own window title flips a spinning symbol every second while
# Claude works. With this setting it leaves the title alone, and Blind
# Claude sets a steady one that starts with "Working" while Claude works.
Write-Host 'Step 6 of 6: letting Blind Claude set the window title.'
try {
    if (Set-ClaudeEnv 'CLAUDE_CODE_DISABLE_TERMINAL_TITLE' '1') {
        Write-Host 'Turned on CLAUDE_CODE_DISABLE_TERMINAL_TITLE in your Claude Code settings. A copy of the old settings file was saved next to it.'
    } else {
        Write-Host 'Already set.'
    }
} catch {
    Write-Host "Could not change your Claude Code settings: $($_.Exception.Message). The mod works without it, but the window title stays Claude Code's own."
}

# The online Edge voice is optional, and off until chosen with /speak edge.
if (Get-Command edge-tts -ErrorAction SilentlyContinue) {
    Write-Host 'The edge-tts program is installed, so the optional Edge voice can be used. Type /speak edge in Claude Code to set it up.'
} else {
    Write-Host 'Optional: the online Edge voice needs the edge-tts program. To use it, install Python, then run: pip install edge-tts'
}

Say "Blind Claude is $verb. Start a new Claude Code session, then type slash blind to hear your settings."
