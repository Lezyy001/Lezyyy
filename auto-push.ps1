# Watches this folder and pushes every change to GitHub automatically.
# Run auto-push.bat (or this file with PowerShell). Press Ctrl+C to stop.
$repo = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $repo

Write-Host "Auto-push running for $repo"
Write-Host "Every change is committed and pushed to origin/main. Press Ctrl+C to stop."

while ($true) {
  $changes = git status --porcelain
  if ($changes) {
    # Wait for edits to settle before committing.
    $before = ($changes -join "`n")
    Start-Sleep -Seconds 10
    $after = (git status --porcelain) -join "`n"
    if ($after -and $after -eq $before) {
      git add -A
      git commit -m "Auto update $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" | Out-Null
      git push origin main
      Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Pushed changes"
    }
  }
  Start-Sleep -Seconds 3
}
