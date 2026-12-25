# Packs one prototype page into a single self-contained HTML file.
# Inlines style.css, app.js and everything in assets/ (as data URIs).
# -Page compare.html packs both flows into the same single file.
# ASCII only: PS 5.1 reads a BOM-less .ps1 as ANSI.
param(
  [Parameter(Mandatory = $true)][string]$Root,
  [string]$Page = 'index.html',
  [Parameter(Mandatory = $true)][string]$Out
)
$ErrorActionPreference = 'Stop'
$utf8 = New-Object Text.UTF8Encoding($false)
$Root = [IO.Path]::GetFullPath($Root).TrimEnd('\', '/')
if (-not [IO.Path]::IsPathRooted($Out)) { $Out = Join-Path $Root $Out }

$css = [IO.File]::ReadAllText((Join-Path $Root 'style.css'), $utf8)
$app = [IO.File]::ReadAllText((Join-Path $Root 'app.js'), $utf8)
$app = [regex]::Replace($app, '(?i)</(script)', '<\/$1')

function Join-Page([string]$name) {
  $html = [IO.File]::ReadAllText((Join-Path $Root $name), $utf8)
  $js = $app
  # The recipient of the new variant should not get the "current" flow in the source.
  if ($html -notmatch 'data-flow="current"') {
    $js = [regex]::Replace($js, '(?s)[ \t]*/\* current:start \*/.*?/\* current:end \*/\r?\n?', '')
  }
  $link = '<link rel="stylesheet" href="style.css">'
  $tag = '<script src="app.js"></script>'
  foreach ($a in $link, $tag) { if (-not $html.Contains($a)) { throw "Not found in ${name}: $a" } }
  # String.Replace, not -replace: app.js is full of $ and would be corrupted.
  $html.Replace($link, "<style>`n$css</style>").Replace($tag, "<script>`n$js</script>")
}

if ($Page -eq 'compare.html') {
  $html = [IO.File]::ReadAllText((Join-Path $Root $Page), $utf8)
  foreach ($name in 'current.html', 'index.html') {
    $src = [regex]::Match($html, 'src="' + [regex]::Escape($name) + '[^"]*"').Value
    if (-not $src) { throw "No iframe for $name in $Page" }
    # srcdoc has no query string, so the page learns that it is embedded from data-embed.
    $doc = (Join-Page $name).Replace('<body ', '<body data-embed ')
    $html = $html.Replace($src, 'srcdoc="' + $doc.Replace('&', '&amp;').Replace('"', '&quot;') + '"')
    # "Open" links point to files the recipient does not have.
    $html = [regex]::Replace($html, '\s*<a href="' + [regex]::Escape($name) + '[^"]*"[^>]*>[^<]*</a>', '')
  }
} else { $html = Join-Page $Page }

$types = @{
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'
  '.webp' = 'image/webp'; '.gif' = 'image/gif'; '.avif' = 'image/avif'
  '.woff2' = 'font/woff2'; '.woff' = 'font/woff'; '.ttf' = 'font/ttf'; '.mp4' = 'video/mp4'
}
$assets = Join-Path $Root 'assets'
if (Test-Path -LiteralPath $assets) {
  # Longest path first, so that a.png never matches inside a.png.webp.
  $files = Get-ChildItem -LiteralPath $assets -Recurse -File | Sort-Object { $_.FullName.Length } -Descending
  foreach ($f in $files) {
    $rel = $f.FullName.Substring($Root.Length + 1).Replace('\', '/')
    if (-not $html.Contains($rel)) { continue }
    $type = $types[$f.Extension.ToLowerInvariant()]
    if (-not $type) { throw "Unknown asset type: $rel" }
    $uri = "data:$type;base64," + [Convert]::ToBase64String([IO.File]::ReadAllBytes($f.FullName))
    $html = $html.Replace("./$rel", $uri).Replace($rel, $uri)
  }
}

New-Item -ItemType Directory -Force ([IO.Path]::GetDirectoryName($Out)) | Out-Null
[IO.File]::WriteAllText($Out, $html, $utf8)
Write-Output "$Out ($((Get-Item -LiteralPath $Out).Length) bytes)"

$left = [regex]::Matches($html, '127\.0\.0\.1|localhost|file://|(?<![A-Za-z])[A-Za-z]:\\|(?<![\w/])\.{0,2}/?assets/[^\s"''`)]+|(?:src|href)="(?!data:|#)[^"]+"|https?://(?!www\.w3\.org/)[^\s"''`)<]+')
if ($left.Count) {
  Write-Output 'Check these, the file may still depend on something outside it:'
  $left | ForEach-Object { '  ' + $_.Value.Substring(0, [Math]::Min(120, $_.Length)) } | Sort-Object -Unique
} else { Write-Output 'No outside references left.' }
