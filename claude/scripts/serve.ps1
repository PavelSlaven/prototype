# Static file server for prototypes. Windows PowerShell 5.1+, no dependencies.
# Listens on 127.0.0.1 only. ASCII only: PS 5.1 reads a BOM-less .ps1 as ANSI.
param(
  [Parameter(Mandatory = $true)][string]$Root,
  [int]$Port = 4173
)
$ErrorActionPreference = 'Stop'
$sep = [IO.Path]::DirectorySeparatorChar
$rootFull = [IO.Path]::GetFullPath($Root).TrimEnd('\', '/') + $sep
if (-not (Test-Path -LiteralPath $rootFull -PathType Container)) { throw "Folder not found: $rootFull" }

$types = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'
  '.webp' = 'image/webp'; '.gif' = 'image/gif'; '.ico' = 'image/x-icon'; '.avif' = 'image/avif'
  '.woff2' = 'font/woff2'; '.woff' = 'font/woff'; '.ttf' = 'font/ttf'; '.mp4' = 'video/mp4'
}

$listener = New-Object Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:$Port/")
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Output "Serving $rootFull at http://127.0.0.1:$Port/"

try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $res = $ctx.Response
    try {
      $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
      $file = [IO.Path]::GetFullPath((Join-Path $rootFull $rel))
      if (Test-Path -LiteralPath $file -PathType Container) { $file = Join-Path $file 'index.html' }
      $inside = $file.StartsWith($rootFull, [StringComparison]::OrdinalIgnoreCase)
      # no-store: the browser must always show the latest edit.
      $res.Headers['Cache-Control'] = 'no-store'
      if ($inside -and (Test-Path -LiteralPath $file -PathType Leaf)) {
        $bytes = [IO.File]::ReadAllBytes($file)
        $type = $types[[IO.Path]::GetExtension($file).ToLowerInvariant()]
        if (-not $type) { $type = 'application/octet-stream' }
      } else {
        $res.StatusCode = 404
        $bytes = [Text.Encoding]::UTF8.GetBytes('404')
        $type = 'text/plain; charset=utf-8'
      }
      Write-Output "$($res.StatusCode) $($ctx.Request.HttpMethod) /$rel"
      $res.ContentType = $type
      $res.ContentLength64 = $bytes.Length
      if ($ctx.Request.HttpMethod -ne 'HEAD') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
    } catch {
      # A dropped connection must not stop the server.
      Write-Output "request failed: $($_.Exception.Message)"
    } finally {
      try { $res.Close() } catch { }
    }
  }
} finally {
  $listener.Close()
}
