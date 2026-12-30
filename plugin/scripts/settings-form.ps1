# Shows the Blind Claude settings window and waits for its answer.
#
#   -Page <file>     the web page to show, written by the mod. It is read
#                    once and then deleted.
#   -Title <text>    the page's title, by which its window is found
#   -Section <name>  the part of the page to start at, or nothing
#   -Minutes <n>     how long the window may stay open
#   -NoOpen          open no window, and print "URL <address>" instead, so a
#                    check can ask for the page itself
#
# The page cannot hand its answer back from a file, so it is served from a
# small web server that only this computer can reach: on 127.0.0.1, on a
# port picked at random, and under a one-time code made here, without
# which every request is refused. The server stops with the first answer.
#
# The window is Microsoft Edge in app mode: a plain window with no tabs or
# address bar, which can be closed for the person once they answer. Where
# Edge is missing the page opens as a tab in the default browser.
#
# Prints one line each:
#   OPEN app | OPEN browser   the window is up
#   PREVIEW <json>            the page asks to hear a voice or a sound
#   ANSWER <json>             OK was pressed: the settings on the page
#   CANCEL                    Cancel or Escape, or the window was closed
#   TIMEOUT                   the window stayed open too long
#   ERROR <text>              the window could not be shown

param(
    [Parameter(Mandatory = $true)][string]$Page,
    [string]$Title = 'Blind Claude settings',
    [string]$Section = '',
    [int]$Minutes = 30,
    [switch]$NoOpen
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$MaxBody = 262144

function Send-Line([string]$line) {
    [Console]::Out.WriteLine($line)
    [Console]::Out.Flush()
}

function Find-Edge {
    foreach ($key in @('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe', 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\msedge.exe')) {
        try {
            $exe = (Get-ItemProperty -LiteralPath $key -ErrorAction Stop).'(default)'
            if ($exe -and (Test-Path -LiteralPath $exe)) { return $exe }
        } catch { }
    }
    foreach ($dir in @(${env:ProgramFiles(x86)}, $env:ProgramFiles, $env:LOCALAPPDATA)) {
        if (-not $dir) { continue }
        $exe = Join-Path $dir 'Microsoft\Edge\Application\msedge.exe'
        if (Test-Path -LiteralPath $exe) { return $exe }
    }
    return $null
}

# Finding, closing and focusing windows.
function Initialize-WindowApi {
    if ('BlindClaude.FormWindow' -as [type]) { return }
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;

namespace BlindClaude {
    public static class FormWindow {
        delegate bool EnumProc(IntPtr window, IntPtr data);
        [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc callback, IntPtr data);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowTextW(IntPtr window, StringBuilder text, int size);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassNameW(IntPtr window, StringBuilder text, int size);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
        [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr window);
        [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr window, uint message, IntPtr w, IntPtr l);
        [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);

        // The visible browser window whose title is exactly `title`.
        public static IntPtr Find(string title) {
            IntPtr found = IntPtr.Zero;
            EnumWindows((window, data) => {
                if (!IsWindowVisible(window)) return true;
                var name = new StringBuilder(64);
                GetClassNameW(window, name, name.Capacity);
                if (!name.ToString().StartsWith("Chrome_WidgetWin")) return true;
                var text = new StringBuilder(512);
                GetWindowTextW(window, text, text.Capacity);
                if (text.ToString() != title) return true;
                found = window;
                return false;
            }, IntPtr.Zero);
            return found;
        }

        public static void Close(IntPtr window) {
            PostMessageW(window, 0x0010, IntPtr.Zero, IntPtr.Zero);
        }
    }
}
'@
}

function Send-Reply($context, [int]$code, [string]$type, [byte[]]$bytes) {
    $response = $context.Response
    try {
        $response.StatusCode = $code
        $response.Headers['Cache-Control'] = 'no-store'
        $response.Headers['X-Content-Type-Options'] = 'nosniff'
        if ($bytes -and $bytes.Length -gt 0) {
            $response.ContentType = $type
            $response.ContentLength64 = $bytes.Length
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
        }
    } catch { }
    try { $response.Close() } catch { }
}

# The request's body as one line, or $null when it is too long.
function Read-Body($request) {
    if ($request.ContentLength64 -gt $MaxBody) { return $null }
    $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
    try {
        $buffer = New-Object char[] ($MaxBody + 1)
        $total = 0
        while ($total -le $MaxBody) {
            $read = $reader.Read($buffer, $total, $buffer.Length - $total)
            if ($read -le 0) { break }
            $total += $read
        }
        if ($total -gt $MaxBody) { return $null }
        return ((New-Object string ($buffer, 0, $total)) -replace '[\r\n]+', ' ')
    } finally {
        $reader.Dispose()
    }
}

$listener = $null
$window = [IntPtr]::Zero
$isApp = $false
$terminal = [IntPtr]::Zero
$result = ''

try {
    if (-not (Test-Path -LiteralPath $Page)) { throw "page not found: $Page" }
    if ($Section -notmatch '^[a-z]{0,20}$') { throw 'bad section name' }
    $html = [System.IO.File]::ReadAllBytes($Page)
    Remove-Item -LiteralPath $Page -Force -ErrorAction SilentlyContinue

    $bytes = New-Object byte[] 16
    $random = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $random.GetBytes($bytes)
    $random.Dispose()
    $token = -join ($bytes | ForEach-Object { $_.ToString('x2') })

    # A free port: try some at random until one can be listened on.
    $port = 0
    for ($try = 0; $try -lt 30 -and $null -eq $listener; $try++) {
        $port = Get-Random -Minimum 49152 -Maximum 65535
        $candidate = New-Object System.Net.HttpListener
        $candidate.Prefixes.Add("http://127.0.0.1:$port/")
        try {
            $candidate.Start()
            $listener = $candidate
        } catch {
            try { $candidate.Close() } catch { }
        }
    }
    if ($null -eq $listener) { throw 'no free port was found on this computer' }
    $origin = "http://127.0.0.1:$port"
    $url = "$origin/$token/"
    if ($Section) { $url += "#part-$Section" }

    if ($NoOpen) {
        Send-Line "URL $url"
    } else {
        Initialize-WindowApi
        $terminal = [BlindClaude.FormWindow]::GetForegroundWindow()
        $edge = Find-Edge
        if ($edge) {
            Start-Process -FilePath $edge -ArgumentList @("--app=$url", '--window-size=860,900')
            $isApp = $true
            Send-Line 'OPEN app'
        } else {
            Start-Process -FilePath $url
            Send-Line 'OPEN browser'
        }
    }

    $parentId = 0
    try { $parentId = (Get-CimInstance Win32_Process -Filter "ProcessId = $PID").ParentProcessId } catch { }

    $deadline = (Get-Date).AddMinutes($Minutes)
    $started = Get-Date
    $lastCheck = Get-Date
    $shell = $null
    $isFocused = $false
    $pending = $listener.BeginGetContext($null, $null)

    while ($result -eq '') {
        if ($pending.AsyncWaitHandle.WaitOne(150)) {
            $context = $listener.EndGetContext($pending)
            $pending = $listener.BeginGetContext($null, $null)
            $request = $context.Request
            $path = $request.Url.AbsolutePath
            $from = $request.Headers['Origin']
            if (-not $path.StartsWith("/$token/")) {
                Send-Reply $context 404 'text/plain' $null
            } elseif ($request.HttpMethod -eq 'GET' -and $path -eq "/$token/") {
                $context.Response.Headers['Content-Security-Policy'] = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'"
                Send-Reply $context 200 'text/html; charset=utf-8' $html
            } elseif ($request.HttpMethod -ne 'POST' -or ($from -and $from -ne $origin)) {
                Send-Reply $context 404 'text/plain' $null
            } elseif ($path -eq "/$token/cancel") {
                Send-Reply $context 204 '' $null
                $result = 'CANCEL'
            } elseif ($path -eq "/$token/preview" -or $path -eq "/$token/answer") {
                $body = Read-Body $request
                if ($null -eq $body) {
                    Send-Reply $context 413 'text/plain' $null
                } elseif ($path -eq "/$token/preview") {
                    Send-Reply $context 204 '' $null
                    Send-Line "PREVIEW $body"
                } else {
                    Send-Reply $context 204 '' $null
                    $result = "ANSWER $body"
                }
            } else {
                Send-Reply $context 404 'text/plain' $null
            }
            continue
        }

        if ((Get-Date) -gt $deadline) { $result = 'TIMEOUT'; break }

        # The app window: found by its title once the page has loaded, brought
        # to the front, and watched, so closing it counts as Cancel.
        if ($isApp) {
            if ($window -eq [IntPtr]::Zero) {
                if (((Get-Date) - $started).TotalSeconds -lt 20) { $window = [BlindClaude.FormWindow]::Find($Title) }
            } elseif (-not [BlindClaude.FormWindow]::IsWindow($window)) {
                $result = 'CANCEL'
                break
            } elseif (-not $isFocused -and ((Get-Date) - $started).TotalSeconds -lt 8) {
                # Windows may leave a window started from the background behind
                # the terminal, so ask for it to come to the front.
                if ([BlindClaude.FormWindow]::GetForegroundWindow() -eq $window) {
                    $isFocused = $true
                } else {
                    try {
                        if ($null -eq $shell) { $shell = New-Object -ComObject WScript.Shell }
                        [void]$shell.AppActivate($Title)
                    } catch { }
                }
            }
        }

        if ($parentId -and ((Get-Date) - $lastCheck).TotalSeconds -gt 5) {
            $lastCheck = Get-Date
            if (-not (Get-Process -Id $parentId -ErrorAction SilentlyContinue)) { $result = 'CANCEL'; break }
        }
    }
} catch {
    $result = "ERROR $($_.Exception.Message)"
}

try { if ($listener) { $listener.Stop(); $listener.Close() } } catch { }
Send-Line $result

# The page closes its own window once it has its answer. Give it a moment,
# then close the window for it. After an answer the keyboard goes back to
# the terminal, if Windows did not hand it there by itself.
try {
    if ($isApp -and $window -ne [IntPtr]::Zero) {
        for ($i = 0; $i -lt 10 -and [BlindClaude.FormWindow]::IsWindow($window); $i++) { Start-Sleep -Milliseconds 100 }
        if ([BlindClaude.FormWindow]::IsWindow($window)) {
            [BlindClaude.FormWindow]::Close($window)
            for ($i = 0; $i -lt 10 -and [BlindClaude.FormWindow]::IsWindow($window); $i++) { Start-Sleep -Milliseconds 100 }
        }
        $isAnswered = $result -eq 'CANCEL' -or $result.StartsWith('ANSWER ')
        if ($isAnswered -and $terminal -ne [IntPtr]::Zero -and [BlindClaude.FormWindow]::IsWindow($terminal) -and [BlindClaude.FormWindow]::GetForegroundWindow() -ne $terminal) {
            [void][BlindClaude.FormWindow]::SetForegroundWindow($terminal)
        }
    }
} catch { }

try { if (Test-Path -LiteralPath $Page) { Remove-Item -LiteralPath $Page -Force } } catch { }
