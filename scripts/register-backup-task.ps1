param([Parameter(Mandatory=$true)][string]$ConfigFile,[string]$At='03:00')
$ErrorActionPreference='Stop'
$projectRoot=Split-Path -Parent $PSScriptRoot
$privateConfig=(Resolve-Path -LiteralPath $ConfigFile).Path
$nodeBinary=(Get-Command node.exe).Source
$worker=Join-Path $PSScriptRoot 'backup-daily.mjs'
# Interactive, least privilege. No credentials or URLs in the task definition.
# Retention is a dry run until the operator explicitly adds --prune after review.
$action=New-ScheduledTaskAction -Execute $nodeBinary -Argument ('"'+$worker+'" "'+$privateConfig+'"') -WorkingDirectory $projectRoot
$trigger=New-ScheduledTaskTrigger -Daily -At $At
$principal=New-ScheduledTaskPrincipal -UserId ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'HALO-Encrypted-Backup' -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'HALO: local encrypted backup; requires logged-in user, network and private operator configuration.'
