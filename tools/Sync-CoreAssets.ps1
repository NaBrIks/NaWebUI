$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$coreRoot = Join-Path $repoRoot "core"
$utf8NoBom = [System.Text.UTF8Encoding]::new($false)

function Copy-FileSynced {
    param(
        [string]$Source,
        [string]$Destination
    )
    if (-not (Test-Path -LiteralPath $Source)) {
        return
    }
    $dir = Split-Path -Parent $Destination
    if (-not (Test-Path -LiteralPath $dir)) {
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
    }
    Copy-Item -LiteralPath $Source -Destination $Destination -Force
}

function Copy-ChildRclJsSynced {
    param(
        [string]$Source,
        [string]$Destination
    )
    if (-not (Test-Path -LiteralPath $Source)) {
        return
    }
    $dir = Split-Path -Parent $Destination
    if (-not (Test-Path -LiteralPath $dir)) {
        New-Item -ItemType Directory -Force -Path $dir | Out-Null
    }
    $content = [System.IO.File]::ReadAllText($Source, $utf8NoBom)
    $content = $content.Replace('from "./na-core.mjs"', 'from "../../NaWebUI.Core/js/na-core.mjs"')
    $content = $content.Replace('from "./na-context-menu.mjs"', 'from "../../NaWebUI.Core/js/na-context-menu.mjs"')
    $content = $content.Replace('from "./na-commands.mjs"', 'from "../../NaWebUI.Core/js/na-commands.mjs"')
    [System.IO.File]::WriteAllText($Destination, $content, $utf8NoBom)
}

function Remove-IfExists {
    param([string]$Path)
    if (Test-Path -LiteralPath $Path) {
        Remove-Item -LiteralPath $Path -Force
    }
}

function Copy-DirSynced {
    param(
        [string]$SourceDir,
        [string]$DestinationDir
    )
    if (-not (Test-Path -LiteralPath $SourceDir)) {
        return
    }
    New-Item -ItemType Directory -Force -Path $DestinationDir | Out-Null
    Get-ChildItem -LiteralPath $SourceDir -Recurse -File | ForEach-Object {
        $rel = $_.FullName.Substring($SourceDir.Length).TrimStart('\', '/')
        $dst = Join-Path $DestinationDir $rel
        Copy-FileSynced -Source $_.FullName -Destination $dst
    }
}

# NaWebUI.Core — single owner of all shared CSS, JS, icons, and i18n JSON dictionaries.
# This avoids ASP.NET Core MapStaticAssets() collisions when external apps consume multiple NuGet packages.
Copy-DirSynced -SourceDir (Join-Path $coreRoot "assets\icons") -DestinationDir (Join-Path $repoRoot "src\NaWebUI.Core\wwwroot\icons")
Copy-DirSynced -SourceDir (Join-Path $coreRoot "i18n") -DestinationDir (Join-Path $repoRoot "src\NaWebUI.Core\wwwroot\i18n")
foreach ($css in @("na-primitives.css", "na-semantic.css", "na-diagram-palette.css", "na-themes.css", "na-density.css", "na-base.css")) {
    Copy-FileSynced -Source (Join-Path $coreRoot "css\$css") -Destination (Join-Path $repoRoot "src\NaWebUI.Core\wwwroot\css\$css")
}
foreach ($js in @("na-core.mjs", "na-dialog.mjs", "na-context-menu.mjs", "na-commands.mjs")) {
    Copy-FileSynced -Source (Join-Path $coreRoot "js\$js") -Destination (Join-Path $repoRoot "src\NaWebUI.Core\wwwroot\js\$js")
}

# Child RCL packages keep ONLY their own unique assets and reference shared Core modules via ../../NaWebUI.Core/js/...
$sharedChildJs = @("na-core.mjs", "na-dialog.mjs", "na-context-menu.mjs", "na-commands.mjs")
$sharedChildCss = @("na-diagram-palette.css")

$childPackages = @(
    @{ Pkg = "NaWebUI.Tooltip";     Css = $null;                  Js = @("na-tooltip.mjs") },
    @{ Pkg = "NaWebUI.Shell";       Css = "na-shell.css";         Js = @("na-shell.mjs") },
    @{ Pkg = "NaWebUI.Ribbon";      Css = "na-ribbon.css";        Js = @("na-ribbon.mjs") },
    @{ Pkg = "NaWebUI.Table";       Css = "na-table.css";         Js = @("na-table.mjs") },
    @{ Pkg = "NaWebUI.ImageViewer"; Css = "na-image-viewer.css";  Js = @("na-image-viewer.mjs") },
    @{ Pkg = "NaWebUI.Timeline";    Css = "na-timeline.css";      Js = @("na-timeline.mjs") },
    @{ Pkg = "NaWebUI.Graph";       Css = "na-graph.css";         Js = @("na-graph.mjs", "na-graph-editor.mjs") },
    @{ Pkg = "NaWebUI.Guide";       Css = "na-guide.css";         Js = @("na-guide.mjs") }
)

foreach ($entry in $childPackages) {
    $pkgRoot = Join-Path $repoRoot "src\$($entry.Pkg)\wwwroot"
    foreach ($dupJs in $sharedChildJs) {
        Remove-IfExists -Path (Join-Path $pkgRoot "js\$dupJs")
    }
    foreach ($dupCss in $sharedChildCss) {
        Remove-IfExists -Path (Join-Path $pkgRoot "css\$dupCss")
    }
    if ($entry.Css) {
        $cssSrc = Join-Path $coreRoot "css\$($entry.Css)"
        if (Test-Path -LiteralPath $cssSrc) {
            Copy-FileSynced -Source $cssSrc -Destination (Join-Path $pkgRoot "css\$($entry.Css)")
        }
    }
    foreach ($jsFile in $entry.Js) {
        $jsSrc = Join-Path $coreRoot "js\$jsFile"
        if (Test-Path -LiteralPath $jsSrc) {
            Copy-ChildRclJsSynced -Source $jsSrc -Destination (Join-Path $pkgRoot "js\$jsFile")
        }
    }
}

Write-Host "Core assets synchronized (shared files owned solely by NaWebUI.Core)."
