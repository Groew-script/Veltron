param([switch]$DryRun)
$ErrorActionPreference = 'SilentlyContinue'

$limite = (Get-Date).AddDays(-7)
$alvos = @(
  $env:TEMP,
  (Join-Path $env:LOCALAPPDATA 'Temp'),
  'C:\Windows\Temp'
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique

$candidatos = @()
foreach ($pasta in $alvos) {
  $ficheiros = Get-ChildItem -Path $pasta -Recurse -File -Force -ErrorAction SilentlyContinue |
    Where-Object { $_.LastWriteTime -lt $limite }
  if ($ficheiros) { $candidatos += $ficheiros }
}

$totalAntes = [int64](($candidatos | Measure-Object -Property Length -Sum).Sum -as [int64])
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
  pastasVerificadas = @($alvos)
  totalCandidatos = $candidatos.Count
  tamanhoTotalBytes = $totalAntes
  removidos = $removidos
  bytesLibertados = $bytesLibertados
} | ConvertTo-Json -Depth 4 -Compress
