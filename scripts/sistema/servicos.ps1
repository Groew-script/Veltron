$ErrorActionPreference = 'SilentlyContinue'

$servicos = Get-CimInstance -ClassName Win32_Service |
  Where-Object { $_.StartMode -eq 'Auto' -and $_.State -ne 'Running' } |
  Select-Object -First 30 |
  ForEach-Object {
    [PSCustomObject]@{
      nome = $_.Name
      titulo = $_.DisplayName
      estado = $_.State
      inicio = $_.StartMode
      codigoSaida = $_.ExitCode
    }
  }

[PSCustomObject]@{
  servicosAutomaticosParados = @($servicos)
} | ConvertTo-Json -Depth 4 -Compress
