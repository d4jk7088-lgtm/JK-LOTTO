# JK Lotto data refresh. Run: powershell -ExecutionPolicy Bypass -File update-data.ps1
param([string]$OutFile = (Join-Path $PSScriptRoot 'data\draws.js'))
$ErrorActionPreference = 'Stop'
$base = "https://www.dhlottery.co.kr/lt645/selectPstLt645InfoNew.do"
# find latest
$latest = 0
$probe = Invoke-RestMethod -Uri "$base`?srchDir=center&srchLtEpsd=99999" -TimeoutSec 30
if ($probe.data.list) { $latest = ($probe.data.list | Measure-Object -Property ltEpsd -Maximum).Maximum }
if ($latest -lt 1200) {
  $p2 = Invoke-RestMethod -Uri "$base`?srchDir=center&srchLtEpsd=1250" -TimeoutSec 30
  $latest = ($p2.data.list | Measure-Object -Property ltEpsd -Maximum).Maximum
}
Write-Output "latest=$latest"
$all = @{}
foreach ($d in $probe.data.list) { $all[[int]$d.ltEpsd] = $d }
if ($p2) { foreach ($d in $p2.data.list) { $all[[int]$d.ltEpsd] = $d } }
$cursor = [int]$latest
while ($cursor -gt 1) {
  $r = $null
  for ($t = 0; $t -lt 3; $t++) {
    try { $r = Invoke-RestMethod -Uri "$base`?srchDir=older&srchCursorLtEpsd=$cursor" -TimeoutSec 30; break } catch { Start-Sleep -Seconds 2 }
  }
  if (-not $r -or -not $r.data.list) { break }
  foreach ($d in $r.data.list) { $all[[int]$d.ltEpsd] = $d }
  $cursor = ($r.data.list | Measure-Object -Property ltEpsd -Minimum).Minimum
  Start-Sleep -Milliseconds 150
}
$keys = $all.Keys | Sort-Object
$sb = New-Object System.Text.StringBuilder
[void]$sb.Append("// draw, yyyymmdd, n1..n6, bonus, rank1 count, rank1 amount`n")
[void]$sb.Append("window.LOTTO_DRAWS=[`n")
$first = $true
foreach ($k in $keys) {
  $d = $all[$k]
  $nums = @([int]$d.tm1WnNo,[int]$d.tm2WnNo,[int]$d.tm3WnNo,[int]$d.tm4WnNo,[int]$d.tm5WnNo,[int]$d.tm6WnNo) | Sort-Object
  $line = "[{0},""{1}"",{2},{3},{4},{5}]" -f $d.ltEpsd, $d.ltRflYmd, ($nums -join ","), $d.bnsWnNo, $d.rnk1WnNope, $d.rnk1WnAmt
  if (-not $first) { [void]$sb.Append(",`n") }
  [void]$sb.Append($line)
  $first = $false
}
[void]$sb.Append("`n];`n")
[System.IO.File]::WriteAllText($OutFile, $sb.ToString(), (New-Object System.Text.UTF8Encoding($false)))
Write-Output ("count=" + $keys.Count + " first=" + $keys[0] + " last=" + $keys[-1])
