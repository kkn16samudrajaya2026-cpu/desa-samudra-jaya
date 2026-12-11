# Jalankan website desa + alamat publik HTTPS sementara (Cloudflare Quick Tunnel).
# Pemakaian: klik kanan > Run with PowerShell, atau:
#   powershell -ExecutionPolicy Bypass -File scripts\start-public.ps1
#
# Alamat publik akan tampil di jendela ini (https://....trycloudflare.com).
# Alamat berubah setiap kali skrip dijalankan ulang.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$cloudflared = Join-Path $root 'tools\cloudflared.exe'

if (-not (Test-Path $cloudflared)) {
  New-Item -ItemType Directory -Force (Join-Path $root 'tools') | Out-Null
  Write-Host 'Mengunduh cloudflared (sekali saja)...'
  Invoke-WebRequest `
    -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' `
    -OutFile $cloudflared
}

$listening = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if (-not $listening) {
  Write-Host 'Menjalankan server desa...'
  $env:TRUST_PROXY = '1'
  Start-Process -FilePath 'node' -ArgumentList 'server.js' -WorkingDirectory $root -WindowStyle Minimized
  Start-Sleep -Seconds 2
}

Write-Host ''
Write-Host 'Membuka alamat publik. Tekan Ctrl+C untuk menghentikan tunnel.'
Write-Host ''
& $cloudflared tunnel --url http://127.0.0.1:3000 --no-autoupdate
