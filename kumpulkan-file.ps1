# Taruh di folder utama proyek (sejajar package.json), lalu jalankan:
#   powershell -ExecutionPolicy Bypass -File .\kumpulkan-file.ps1
# Hasil: paket-untuk-claude.txt (satu file berisi kode yang dibutuhkan, TANPA .env / password)

$root = (Get-Location).Path
$out  = Join-Path $root "paket-untuk-claude.txt"
$list = New-Object System.Collections.Generic.List[string]

function Add-File($p) {
  if ((Test-Path $p -PathType Leaf) -and -not $list.Contains($p)) { $list.Add($p) }
}

# Backend: route, controller, server yang berkaitan dengan admin/pembayaran/pesanan/keuangan
$be = Join-Path $root "backend"
if (Test-Path $be) {
  Get-ChildItem $be -Recurse -File -Filter *.js |
    Where-Object { $_.FullName -notmatch "node_modules|\\tests?\\" -and
                   $_.Name -match "admin|payment|order|finance|route|server|app|index|cart|promo" } |
    ForEach-Object { Add-File $_.FullName }
}

# Frontend: API client, model, semua file admin
Add-File (Join-Path $root "src\services\apiClient.ts")
Add-File (Join-Path $root "src\app\commerce.ts")
$adm = Join-Path $root "src\app\admin"
if (Test-Path $adm) {
  Get-ChildItem $adm -Recurse -File -Include *.ts,*.tsx | ForEach-Object { Add-File $_.FullName }
}

# Frontend: halaman checkout / QRIS (dicari lewat teksnya)
$src = Join-Path $root "src"
if (Test-Path $src) {
  Get-ChildItem $src -Recurse -File -Include *.ts,*.tsx |
    Select-String -Pattern "Konfirmasi pesanan|Saya sudah mengirim bukti|Pembayaran QRIS" -List |
    ForEach-Object { Add-File $_.Path }
}

if ($list.Count -eq 0) { Write-Host "Tidak ada file ditemukan. Pastikan skrip dijalankan di folder utama proyek."; exit 1 }

Set-Content -Path $out -Value "" -Encoding UTF8
foreach ($f in $list) {
  $rel = $f.Substring($root.Length + 1)
  Add-Content -Path $out -Value "`n===== $rel =====" -Encoding UTF8
  Add-Content -Path $out -Value (Get-Content $f -Raw) -Encoding UTF8
}

$kb = [math]::Round((Get-Item $out).Length / 1KB, 1)
Write-Host "Selesai: $($list.Count) file, $kb KB -> $out"
$list | ForEach-Object { Write-Host " - " $_.Substring($root.Length + 1) }