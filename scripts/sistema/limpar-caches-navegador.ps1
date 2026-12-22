param([switch]$DryRun)
$ErrorActionPreference = 'SilentlyContinue'

$pastas = @(
  (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data\Default\Cache'),
  (Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data\Default\Cache'),
  (Join-Path $env:LOCALAPPDATA 'Mozilla\Firefox\Profiles')
) | Where-Object { $_ -and (Test-Path $_) }

$candidatos = @()
foreach ($p in $pastas) {
  if ($p -like '*Firefox*') {
    $sub = Get-ChildItem -Path $p -Directory -ErrorAction SilentlyContinue | ForEach-Object { Join-Path $_.FullName 'cache2' } | Where-Object { Test-Path $_ }
    foreach ($s in $sub) {
      $candidatos += Get-ChildItem -Path $s -Recurse -File -Force -ErrorAction SilentlyContinue
    }
  } else {
    $candidatos += Get-ChildItem -Path $p -Recurse -File -Force -ErrorAction SilentlyContinue
  }
}

$totalBytes = [int64](($candidatos | Measure-Object -Property Length -Sum).Sum -as [int64])
$removidos = 0
$bytesLibertados = [int64]0

if (-not $DryRun) {
  foreach ($f in $candidatos) {
    $tam = [int64]$f.Length
    Remove-Item -LiteralPath $f.FullName -Force -ErrorAction SilentlyContinue
    if (-not (Test-Path -LiteralPath $f.FullName)) {
      $removidos++
      $bytesLibertados += $tam
    }
  }
}

[PSCustomObject]@{
  dryRun = [bool]$DryRun
  pastasVerificadas = @($pastas)
  totalCandidatos = $candidatos.Count
  tamanhoTotalBytes = $totalBytes
  removidos = $removidos
  bytesLibertados = $bytesLibertados
} | ConvertTo-Json -Depth 4 -Compress
