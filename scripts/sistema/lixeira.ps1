param([switch]$DryRun)
$ErrorActionPreference = 'SilentlyContinue'

$shell = New-Object -ComObject Shell.Application
$lixeira = $shell.NameSpace(0xA)
$itens = if ($lixeira) { @($lixeira.Items()) } else { @() }
$totalBytes = [int64]0
foreach ($item in $itens) {
  $totalBytes += [int64]$item.Size
}

$limpa = $false
if (-not $DryRun) {
  Clear-RecycleBin -Force -ErrorAction SilentlyContinue
  $limpa = $true
}

[PSCustomObject]@{
  dryRun = [bool]$DryRun
  totalItens = $itens.Count
  tamanhoTotalBytes = $totalBytes
  limpa = $limpa
} | ConvertTo-Json -Depth 4 -Compress
