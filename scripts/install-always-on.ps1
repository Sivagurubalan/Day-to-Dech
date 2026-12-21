$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$SupervisorScript = Join-Path $RepoRoot "scripts\server-supervisor.mjs"
$NodeExe = (Get-Command node -ErrorAction Stop).Source
$LogDir = Join-Path $env:LOCALAPPDATA "DayToDech"
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$LauncherVbs = Join-Path $LogDir "launch-hidden.vbs"

# Invisible Windows script wrapper so no PowerShell/CMD window pops up at logon
$vbsBody = @"
Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "$RepoRoot"
WshShell.Run """$NodeExe"" ""$SupervisorScript""", 0, False
"@
Set-Content -Path $LauncherVbs -Value $vbsBody -Encoding ASCII

$TaskName = "Day-to-Dech-Always-On-Server"
$Action = New-ScheduledTaskAction -Execute "wscript.exe" -Argument """$LauncherVbs""" -WorkingDirectory $RepoRoot
$Trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$Settings = New-ScheduledTaskSettingsSet `
  -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries `
  -StartWhenAvailable `
  -ExecutionTimeLimit ([TimeSpan]::Zero) `
  -RestartCount 99 `
  -RestartInterval (New-TimeSpan -Minutes 1)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $Action `
  -Trigger $Trigger `
  -Settings $Settings `
  -Description "Keeps Day-to-Dech Web (8081) and API (4000) servers live 24/7 with automatic health restarts." `
  -Force | Out-Null

Write-Output "Registered Windows Scheduled Task '$TaskName' (runs hidden at logon, auto-restarts on failure)."
