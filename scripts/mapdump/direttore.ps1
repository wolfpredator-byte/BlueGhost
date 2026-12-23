# Prepara i pezzi del Direttore (public/direttore-scena.js) in content/gioco/direttore.
#   direttore.ps1 -Exe <mapdump.exe> -Out <content/gioco/direttore>      (con CHARM impostata, dalla cartella "run")
#   direttore.ps1 -Da <cartella con i PNG già estratti> -Out <content/gioco/direttore>
param([string]$Exe, [string]$Da, [Parameter(Mandatory)][string]$Out)
Add-Type -AssemblyName System.Drawing
$scena = (Get-Content "$PSScriptRoot/../../public/direttore-scena.js", "$PSScriptRoot/../../public/direttore.js" -Raw) -join "`n"
$pezzi = [regex]::Matches($scena, "'((?:80C2|8133)[0-9A-F]{4})'") | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique
if (-not $Da) {
  $Da = Join-Path ([IO.Path]::GetTempPath()) 'direttore-pezzi'; New-Item -ItemType Directory -Force $Da | Out-Null
  $pezzi | Set-Content "$Da/elenco.txt"; & $Exe save $Da "$Da/elenco.txt"
}
New-Item -ItemType Directory -Force $Out | Out-Null
# Le immagini grandi e piene diventano JPEG su fondo nero: pesano molto meno.
$jpg = '81334FF1', '80C2366E', '80C23671'
$enc = [Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$q = [Drawing.Imaging.EncoderParameters]::new(1); $q.Param[0] = [Drawing.Imaging.EncoderParameter]::new([Drawing.Imaging.Encoder]::Quality, [long]88)
$indice = [ordered]@{}
foreach ($h in $pezzi) {
  $f = Get-ChildItem $Da -Filter "$h*.png" -Recurse | Select-Object -First 1
  if (-not $f) { Write-Warning "Manca $h"; continue }
  if ($h -in $jpg) {
    $i = [Drawing.Image]::FromFile($f.FullName); $b = [Drawing.Bitmap]::new($i.Width, $i.Height, [Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [Drawing.Graphics]::FromImage($b); $g.DrawImage($i, 0, 0, $i.Width, $i.Height); $b.Save("$Out/$h.jpg", $enc, $q); $g.Dispose(); $b.Dispose(); $i.Dispose(); $indice[$h] = 'jpg'
  } else { Copy-Item $f.FullName "$Out/$h.png" -Force; $indice[$h] = 'png' }
}
$indice | ConvertTo-Json | Set-Content "$Out/pezzi.json"
"$($indice.Count) pezzi, $([math]::Round((Get-ChildItem $Out | Measure-Object Length -Sum).Sum / 1MB, 1)) MB"
