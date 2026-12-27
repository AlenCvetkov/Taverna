param(
    [Parameter(Mandatory=$true)][string]$Runtime,
    [string]$Destination
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$jar = Join-Path $root 'target\taverna.jar'
if (-not (Test-Path -LiteralPath $jar)) { throw 'Build target/taverna.jar with Maven first.' }
if (-not (Test-Path -LiteralPath (Join-Path $Runtime 'bin\java.exe'))) { throw 'Provide an extracted Windows x64 JRE 21 directory.' }
if (-not $Destination) { $Destination = Join-Path $root 'dist\Taverna-Demo-Windows-x64.zip' }
if (Test-Path -LiteralPath $Destination) { throw 'Choose a new destination for the ZIP.' }
$destinationFolder = Split-Path -Parent ([System.IO.Path]::GetFullPath($Destination))
[System.IO.Directory]::CreateDirectory($destinationFolder) | Out-Null
$bundle = Join-Path $root ('target\demo-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $bundle | Out-Null
Copy-Item -LiteralPath $jar -Destination $bundle
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'windows\Taverna Demo.cmd') -Destination $bundle
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'windows\Taverna Phone.cmd') -Destination $bundle
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'windows\START.txt') -Destination $bundle
Copy-Item -LiteralPath $Runtime -Destination (Join-Path $bundle 'runtime') -Recurse
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($bundle,[System.IO.Path]::GetFullPath($Destination))
Write-Output $Destination
