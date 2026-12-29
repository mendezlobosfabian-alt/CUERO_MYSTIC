$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $PSScriptRoot
$fuente = Join-Path $PSScriptRoot "MysticLeatherLauncher.cs"
$destino = Join-Path $raiz "MysticLeather.exe"

Add-Type -Path $fuente `
  -OutputType WindowsApplication `
  -OutputAssembly $destino `
  -ReferencedAssemblies @("System.Windows.Forms.dll", "System.Drawing.dll")

Write-Host "Ejecutable creado: $destino"
