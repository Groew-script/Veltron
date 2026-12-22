$ErrorActionPreference = 'SilentlyContinue'

$tarefas = Get-ScheduledTask |
  Where-Object { $_.State -ne 'Disabled' -and $_.TaskPath -notlike '\Microsoft\Windows\*' } |
  Select-Object -First 40 |
  ForEach-Object {
    [PSCustomObject]@{
      nome = $_.TaskName
      caminho = $_.TaskPath
      estado = $_.State.ToString()
    }
  }

[PSCustomObject]@{
  tarefasAtivas = @($tarefas)
} | ConvertTo-Json -Depth 4 -Compress
