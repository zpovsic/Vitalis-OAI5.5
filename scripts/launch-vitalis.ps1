$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$port = 4173
$appUrl = "http://localhost:$port"
$dataDir = Join-Path $env:LOCALAPPDATA "Vitalis"
$profileDir = Join-Path $dataDir "BrowserProfile"
$logFile = Join-Path $dataDir "server.log"
$errLogFile = Join-Path $dataDir "server-error.log"

New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
New-Item -ItemType Directory -Force -Path $profileDir | Out-Null

function Test-ServerReady {
  param([string]$Url)
  try {
    $request = [System.Net.HttpWebRequest]::Create($Url)
    $request.Timeout = 800
    $request.Method = "GET"
    $response = $request.GetResponse()
    $status = [int]$response.StatusCode
    $response.Close()
    return ($status -ge 200 -and $status -lt 500)
  } catch {
    return $false
  }
}

function Show-ErrorDialog {
  param([string]$Message)
  try {
    $wshell = New-Object -ComObject WScript.Shell
    $wshell.Popup($Message, 0, "Vitalis Launcher", 16) | Out-Null
  } catch {
    Write-Error $Message
  }
}

function Resolve-VpPath {
  $cmd = Get-Command vp -ErrorAction SilentlyContinue
  if ($cmd -and $cmd.Source) {
    return $cmd.Source
  }
  $candidates = @(
    (Join-Path $env:USERPROFILE ".vite-plus\bin\vp.exe"),
    (Join-Path $env:LOCALAPPDATA "vite-plus\bin\vp.exe")
  )
  foreach ($candidate in $candidates) {
    if (Test-Path $candidate) {
      return $candidate
    }
  }
  return $null
}

function Resolve-BrowserPath {
  $candidates = @(
    (Join-Path $env:ProgramFiles "Google\Chrome\Application\chrome.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Google\Chrome\Application\chrome.exe"),
    (Join-Path $env:LocalAppData "Google\Chrome\Application\chrome.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "Microsoft\Edge\Application\msedge.exe"),
    (Join-Path $env:ProgramFiles "Microsoft\Edge\Application\msedge.exe")
  )
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path $candidate)) {
      return $candidate
    }
  }
  return $null
}

$serverProc = $null

try {
  if (-not (Test-ServerReady -Url $appUrl)) {
    $vpPath = Resolve-VpPath
    if (-not $vpPath) {
      Show-ErrorDialog "Could not find Vite+ (vp.exe). Please make sure vp is installed."
      exit 1
    }

    $distIndex = Join-Path $repoRoot "dist\index.html"
    if (-not (Test-Path $distIndex)) {
      $buildProc = Start-Process -FilePath $vpPath `
        -ArgumentList @("build") `
        -WorkingDirectory $repoRoot `
        -WindowStyle Hidden `
        -Wait `
        -PassThru `
        -RedirectStandardOutput $logFile `
        -RedirectStandardError $errLogFile

      if ($buildProc.ExitCode -ne 0) {
        Show-ErrorDialog "Vitalis failed to build. Check logs at:`n$errLogFile"
        exit 1
      }
    }

    $serverProc = Start-Process -FilePath $vpPath `
      -ArgumentList @("preview", "--port", "$port", "--strictPort") `
      -WorkingDirectory $repoRoot `
      -WindowStyle Hidden `
      -PassThru `
      -RedirectStandardOutput $logFile `
      -RedirectStandardError $errLogFile

    $ready = $false
    for ($i = 0; $i -lt 60; $i++) {
      if ($serverProc.HasExited) {
        break
      }
      if (Test-ServerReady -Url $appUrl) {
        $ready = $true
        break
      }
      Start-Sleep -Milliseconds 250
    }

    if (-not $ready) {
      Show-ErrorDialog "Vitalis server did not start on $appUrl.`nCheck logs at: $errLogFile"
      exit 1
    }
  }

  $browserPath = Resolve-BrowserPath
  if ($browserPath) {
    $browserArgs = @(
      "--app=$appUrl",
      "`"--user-data-dir=$profileDir`"",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-mode"
    )
    $browserProc = Start-Process -FilePath $browserPath -ArgumentList $browserArgs -PassThru
    if ($serverProc -and $browserProc) {
      Wait-Process -Id $browserProc.Id -ErrorAction SilentlyContinue
    }
  } else {
    Start-Process $appUrl
    # Leave server running if opened in the user's default browser
    $serverProc = $null
  }
} finally {
  if ($serverProc -and -not $serverProc.HasExited) {
    & taskkill.exe /PID $serverProc.Id /T /F 2>$null | Out-Null
  }
}
