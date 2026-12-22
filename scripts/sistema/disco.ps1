$ErrorActionPreference = 'SilentlyContinue'

$drives = Get-PSDrive -PSProvider FileSystem | ForEach-Object {
  [PSCustomObject]@{
    nome = $_.Name
    usadoBytes = $_.Used
    livreBytes = $_.Free
    totalBytes = ($_.Used + $_.Free)
  }
}

$pastasPerfil = Get-ChildItem -Path $env:USERPROFILE -Directory -Force -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -notin @('AppData', 'OneDrive') -or $_.Name -eq 'AppData' } |
  ForEach-Object {
    $soma = (Get-ChildItem -Path $_.FullName -Recurse -File -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
    [PSCustomObject]@{
      caminho = $_.FullName
      tamanhoBytes = [int64]($soma -as [int64])
    }
  } |
  Sort-Object tamanhoBytes -Descending |
  Select-Object -First 10

[PSCustomObject]@{
  discos = @($drives)
  topPastasPerfil = @($pastasPerfil)
} | ConvertTo-Json -Depth 4 -Compress
