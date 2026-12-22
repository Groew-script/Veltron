$ErrorActionPreference = 'SilentlyContinue'

$discos = Get-PhysicalDisk | ForEach-Object {
  $rel = $_ | Get-StorageReliabilityCounter -ErrorAction SilentlyContinue
  [PSCustomObject]@{
    nome = $_.FriendlyName
    tipo = $_.MediaType
    saude = $_.HealthStatus
    estadoOperacional = $_.OperationalStatus
    tamanhoGB = [math]::Round($_.Size / 1GB, 1)
    temperaturaC = $rel.Temperature
    desgastePct = $rel.Wear
    errosLeitura = $rel.ReadErrorsTotal
  }
}

[PSCustomObject]@{
  dispositivos = @($discos)
} | ConvertTo-Json -Depth 4 -Compress
