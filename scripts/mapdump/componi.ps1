# Unisce i pezzi estratti dal gioco (PNG chiamati come il loro hash) e crea le immagini di content/gioco/mappe.
# Uso: pwsh scripts/mapdump/componi.ps1 -Da <cartella dei PNG> [-Solo zme,nessus]
param([Parameter(Mandatory)][string]$Da, [string[]]$Solo, [string]$In = (Join-Path $PSScriptRoot '../../content/gioco/mappe'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$In = (New-Item -ItemType Directory -Force $In).FullName; $Da = (Resolve-Path $Da).Path
# Pezzo = hash, x, y nell'immagine finale. Le misure devono restare uguali a quelle di server/maps.js.
$mappe = @(
  @{ n = 'zme'; w = 2710; h = 2377; t = @(@('80C23926', 0, 0), @('80C2392B', 'buco', 922, 520)) }
  @{ n = 'cosmodromo'; w = 3038; h = 3339; t = @(, @('80C239B5', 0, 0)) }
  @{ n = 'luna'; w = 2100; h = 2445; t = @(, @('80C23AE9', -150, -1500)) }
  @{ n = 'europa'; w = 3652; h = 2911; t = @(, @('80C23B01', 0, 0)) }
  @{ n = 'nessus'; w = 2499; h = 1791; t = @(@('80C235B7', 0, 0), @('80C235B9', 'buco', 1494, 1076)) }
  @{ n = 'citta-sognante'; w = 2829; h = 2421; t = @(, @('80C23565', 0, 0)) }
  @{ n = 'tronomondo'; w = 3950; h = 2855; t = @(, @('80C238EB', 0, 0)) }
  @{ n = 'neomuna'; w = 2897; h = 2415; t = @(, @('80C2354E', 0, 0)) }
  @{ n = 'torre'; w = 3500; h = 2333; t = @(, @('80C23AAD', 0, 0)) }
  @{ n = 'frontiera'; w = 3648; h = 2052; t = @(, @('81335159', 0, 0)) }
  @{ n = 'kepler'; w = 3466; h = 3182; t = @(@('80C24032', 0, 0), @('80C24035', 1733, 0), @('80C24036', 0, 1591), @('80C24038', 1733, 1591)) }
  @{ n = 'pallido-cuore'; w = 8700; h = 3088; t = @(@('80C24068', 0, 0), @('80C2406B', 2700, 0), @('80C2406C', 5400, 0)) }
)
$jpeg = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
foreach ($m in $mappe) {
  if ($Solo -and $m.n -notin $Solo) { continue }
  $b = [Drawing.Bitmap]::new([int]$m.w, [int]$m.h, [Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::FromArgb(8, 12, 20))
  # Nel gioco le mappe sono quasi trasparenti: qui le linee diventano più visibili.
  $cm = [Drawing.Imaging.ColorMatrix]::new(); $cm.Matrix33 = 2.6
  $ia = [Drawing.Imaging.ImageAttributes]::new(); $ia.SetColorMatrix($cm)
  $base = $null
  foreach ($t in $m.t) {
    $im = [Drawing.Bitmap]::new((Join-Path $Da "$($t[0]).png")); $x = $t[1]; $y = $t[2]
    if ($x -eq 'buco') {
      # Il pezzo riempie un rettangolo vuoto della mappa: da un punto interno cerco i quattro bordi e lo centro.
      $cx = $t[2]; $cy = $t[3]
      $lato = { param([int]$dx, [int]$dy) $i = 0; while ($base.GetPixel($cx + $dx * $i, $cy + $dy * $i).A -eq 0 -and $i -lt 400) { $i++ }; $i }
      $l = & $lato -1 0; $r = & $lato 1 0; $u = & $lato 0 -1; $d = & $lato 0 1
      $x = [math]::Round($cx + ($r - $l - $im.Width) / 2); $y = [math]::Round($cy + ($d - $u - $im.Height) / 2)
      "$($m.n): buco $($l + $r)x$($u + $d), pezzo $($im.Width)x$($im.Height) in $x,$y"
    }
    $g.DrawImage($im, [Drawing.Rectangle]::new([int]$x, [int]$y, $im.Width, $im.Height), 0, 0, $im.Width, $im.Height, [Drawing.GraphicsUnit]::Pixel, $ia)
    if ($base) { $im.Dispose() } else { $base = $im }
  }
  $p = [Drawing.Imaging.EncoderParameters]::new(1); $p.Param[0] = [Drawing.Imaging.EncoderParameter]::new([Drawing.Imaging.Encoder]::Quality, [long]86)
  $b.Save((Join-Path $In "$($m.n).jpg"), $jpeg, $p); $g.Dispose(); $b.Dispose(); $base.Dispose()
  "$($m.n).jpg fatto"
}
