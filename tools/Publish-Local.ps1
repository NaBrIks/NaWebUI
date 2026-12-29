param(
    [string]$OutputDir = "",
    [switch]$BuildConsumers
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$syncScript = Join-Path $PSScriptRoot "Sync-CoreAssets.ps1"
$localConfigPath = Join-Path $repoRoot "local\local-consumers.json"
$localConfig = $null

if (Test-Path -LiteralPath $localConfigPath) {
    $localConfig = Get-Content -LiteralPath $localConfigPath -Raw | ConvertFrom-Json
}

if ([string]::IsNullOrWhiteSpace($OutputDir)) {
    if ($null -ne $localConfig -and -not [string]::IsNullOrWhiteSpace($localConfig.nugetFeed)) {
        $OutputDir = [string]$localConfig.nugetFeed
    }
    else {
        $OutputDir = Join-Path $repoRoot "artifacts\nuget"
    }
}

Write-Host "Synchronizing core assets..."
$global:LASTEXITCODE = 0
& $syncScript
if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) {
    throw "Sync-CoreAssets.ps1 failed with exit code $LASTEXITCODE."
}

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
Write-Host "Packing NaWebUI packages into: $OutputDir"

$packages = @(
    "NaWebUI.Core",
    "NaWebUI.Tooltip",
    "NaWebUI.Shell",
    "NaWebUI.Ribbon",
    "NaWebUI.Table",
    "NaWebUI.ImageViewer",
    "NaWebUI.Timeline",
    "NaWebUI.Graph",
    "NaWebUI.Guide"
)

foreach ($pkg in $packages) {
    $csproj = Join-Path $repoRoot "src\$pkg\$pkg.csproj"
    Write-Host "Packing $pkg..."
    dotnet pack $csproj -c Release -o $OutputDir --nologo
    if ($LASTEXITCODE -ne 0) {
        throw "dotnet pack failed for $pkg with exit code $LASTEXITCODE."
    }
}

if ($BuildConsumers -and $null -ne $localConfig -and $null -ne $localConfig.consumers) {
    foreach ($consumer in $localConfig.consumers) {
        if (-not $consumer.enabled) {
            continue
        }
        $target = if ($consumer.project) { [string]$consumer.project } elseif ($consumer.path) { [string]$consumer.path } else { "" }
        if ([string]::IsNullOrWhiteSpace($target)) {
            continue
        }
        Write-Host "Building consumer: $target"
        dotnet build $target -c Release --nologo
        if ($LASTEXITCODE -ne 0) {
            throw "dotnet build failed for consumer '$target' with exit code $LASTEXITCODE."
        }
    }
}

Write-Host "Done. Packages published to: $OutputDir"
