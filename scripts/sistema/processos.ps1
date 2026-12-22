$ErrorActionPreference = 'SilentlyContinue'

$procs = Get-Process |
  Sort-Object CPU -Descending |
  Select-Object -First 20 |
  ForEach-Object {
    [PSCustomObject]@{
      id = $_.Id
      nome = $_.ProcessName
      cpuSegundos = [math]::Round(($_.CPU -as [double]), 2)
      memoriaMB = [math]::Round($_.WorkingSet64 / 1MB, 1)
    }
  }

[PSCustomObject]@{
  totalProcessos = (Get-Process).Count
  topProcessos = @($procs)
} | ConvertTo-Json -Depth 4 -Compress
