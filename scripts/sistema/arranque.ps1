$ErrorActionPreference = 'SilentlyContinue'

$itens = Get-CimInstance -ClassName Win32_StartupCommand | ForEach-Object {
  [PSCustomObject]@{
    nome = $_.Name
    comando = $_.Command
    localizacao = $_.Location
    utilizador = $_.User
  }
}

[PSCustomObject]@{
  arranque = @($itens)
} | ConvertTo-Json -Depth 4 -Compress
