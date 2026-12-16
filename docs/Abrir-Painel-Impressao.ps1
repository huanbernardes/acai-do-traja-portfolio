param(
  [Parameter(Mandatory = $true)][uri]$Url,
  [switch]$Configurar
)
$ErrorActionPreference = 'Stop'
if ($Url.Scheme -notin @('https', 'http')) { throw 'Informe a URL HTTP/HTTPS do painel.' }
$opcoesChrome = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$chromeLoja = $opcoesChrome | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (!$chromeLoja) { throw 'Google Chrome não encontrado. Instale o Chrome e tente novamente.' }
$perfilImpressao = Join-Path $env:LOCALAPPDATA 'AcaiDoTraja\ChromeImpressao'
$argumentosLoja = @("--user-data-dir=`"$perfilImpressao`"", "--app=`"$($Url.AbsoluteUri)`"")
if (!$Configurar) { $argumentosLoja += '--kiosk-printing' }
Start-Process -FilePath $chromeLoja -ArgumentList $argumentosLoja
