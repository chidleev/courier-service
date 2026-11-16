# Рендер диаграмм отчёта через локальный PlantUML (G:\PlantUML Local Render).
# Использование: powershell -ExecutionPolicy Bypass -File scripts\render-diagrams.ps1
param(
    [string]$PlantUmlHome = "G:\PlantUML Local Render",
    [string]$OutputDir = "report\figures"
)

$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$sourceDir = Join-Path $projectRoot "docs\diagrams"
$outputPath = Join-Path $projectRoot $OutputDir

$jar = Get-ChildItem -Path (Join-Path $PlantUmlHome "Plantuml") -Filter "plantuml*.jar" |
    Select-Object -First 1
if (-not $jar) {
    throw "PlantUML jar не найден в $PlantUmlHome\Plantuml"
}

$dot = Join-Path $PlantUmlHome "Graphviz\bin\dot.exe"
if (Test-Path $dot) {
    $env:PATH = "$(Split-Path -Parent $dot);$env:PATH"
    $env:GRAPHVIZ_DOT = $dot
}

New-Item -ItemType Directory -Force -Path $outputPath | Out-Null

$sources = Get-ChildItem -Path $sourceDir -Filter "*.puml" | Sort-Object Name
foreach ($source in $sources) {
    Write-Host "Рендер: $($source.Name)"
    & java -jar $jar.FullName -tpng -o $outputPath $source.FullName
    if ($LASTEXITCODE -ne 0) {
        throw "Ошибка PlantUML при обработке $($source.Name)"
    }
}

Write-Host "Готово. PNG сохранены в $outputPath"
