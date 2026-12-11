# Panduan Onlinekan Website Desa Samudra Jaya

Website ini sudah siap dipakai di kantor desa maupun oleh warga. Yang perlu
ditambahkan hanyalah **HTTPS** dan **alamat yang bisa diakses publik**. Aplikasi
Node.js tetap berjalan di belakang reverse proxy, sehingga sertifikat HTTPS
diurus oleh Cloudflare atau Caddy — bukan oleh aplikasi.

| Skenario | Cocok untuk | HTTPS | Biaya |
|---|---|---|---|
| **A. Quick Tunnel** | Uji coba cepat tanpa domain | Otomatis | Gratis |
| **B. Cloudflare Tunnel + domain** | Kantor dengan internet biasa, tanpa IP publik | Otomatis | Domain saja |
| **C. VPS + domain + Caddy** | Pemakaian jangka panjang, akses 24 jam | Otomatis | VPS + domain |
| **D. Jaringan kantor (LAN)** | Staff di kantor saja | Tidak perlu | Gratis |

> **Rekomendasi:** untuk website resmi desa yang diakses warga, gunakan
> **B** (paling murah, PC kantor tetap dipakai) atau **C** (paling stabil).

---

## Variabel lingkungan

| Variabel | Default | Keterangan |
|---|---|---|
| `HOST` | `127.0.0.1` | Alamat bind. `0.0.0.0` untuk LAN. Di belakang proxy tetap `127.0.0.1`. |
| `PORT` | `3000` | Port aplikasi. |
| `TRUST_PROXY` | mati | Isi `1` **hanya** jika di belakang Caddy/Cloudflare Tunnel. Membuat aplikasi membaca IP asli warga dan memasang cookie `Secure`. |
| `PUBLIC_URL` | – | Alamat publik, mis. `https://desa.example.id`. Hanya untuk tampilan log dan peringatan HTTPS. |

Bisa juga lewat argumen: `node server.js --host 0.0.0.0 --port 3000`.

---

## A. Tanpa domain: Quick Tunnel (sementara)

Cara tercepat untuk membuktikan situs bisa dibuka warga dari HP. Tidak perlu
domain, akun, atau IP publik.

```powershell
cd C:\Desa
powershell -ExecutionPolicy Bypass -File scripts\start-public.ps1
```

Skrip akan mengunduh `cloudflared` (sekali), menjalankan server, lalu menampilkan:

```
https://kata-kata-acak.trycloudflare.com
```

Batasan yang perlu dipahami:

- Alamat **berubah** setiap skrip dijalankan ulang.
- Tidak ada jaminan uptime; cocok untuk demo/uji coba, **bukan** alamat resmi desa.
- Komputer harus menyala dan terhubung internet selama situs dipakai.

Untuk alamat yang tetap, lanjut ke bagian B.

---

## B. Cloudflare Tunnel + domain

Cocok jika kantor memakai internet rumah/indihome biasa dan tidak punya IP
statis. Server tetap di PC kantor; Cloudflare yang menyediakan HTTPS.

### 1. Pilih dan siapkan domain

**Opsi gratis resmi (disarankan untuk desa):** ajukan domain `*.desa.id` melalui
program pemerintah — biasanya lewat **Diskominfo Kabupaten Bekasi** atau
Pengelola Nama Domain Internet Indonesia (PANDI). Siapkan surat permohonan dari
kepala desa, data organisasi, dan kontak admin. Prosesnya beberapa hari kerja.
Contoh yang diajukan: `samudrajaya.desa.id`.

**Opsi cepat berbayar:** beli domain di registrar seperti Rumahweb, Domainesia,
atau Niagahoster. Domain `.my.id` biasanya puluhan ribu rupiah per tahun; `.id`
menyesuaikan harga registrar. Setelah punya domain, arahkan nameserver-nya ke
Cloudflare (gratis).

### 2. Jalankan website

**Windows (PowerShell):**

```powershell
cd C:\Desa
$env:TRUST_PROXY="1"
$env:PUBLIC_URL="https://desa.example.id"
node server.js
```

**Linux:**

```bash
cd /var/www/desa
TRUST_PROXY=1 PUBLIC_URL=https://desa.example.id node server.js
```

### 3. Pasang cloudflared

Unduh dari
<https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/>.
Pada proyek ini, `scripts/start-public.ps1` mengunduhnya otomatis ke
`tools/cloudflared.exe`.

### 4. Buat tunnel permanen

```bash
cloudflared tunnel login
cloudflared tunnel create desa
cloudflared tunnel route dns desa desa.example.id
```

Buat `config.yml`:

```yaml
tunnel: <TUNNEL_ID>
credentials-file: C:\Users\<user>\.cloudflared\<TUNNEL_ID>.json
ingress:
  - hostname: desa.example.id
    service: http://127.0.0.1:3000
  - service: http_status:404
```

Jalankan:

```bash
cloudflared tunnel run desa
```

Pasang sebagai layanan agar otomatis hidup setelah reboot:

```bash
# Linux
sudo cloudflared service install

# Windows (PowerShell sebagai Administrator)
cloudflared service install
```

> Di Windows, layanan berjalan sebagai akun SYSTEM. Pastikan `config.yml` dan
> file kredensial dapat dibaca akun tersebut, atau jalankan
> `cloudflared tunnel run desa` lewat shortcut di folder Startup.

### 5. Pastikan HTTPS terbaca aplikasi

`TRUST_PROXY=1` membuat aplikasi:

- membaca IP asli warga dari header proxy (rate limit login tetap akurat),
- menandai cookie sesi dengan `Secure` (hanya dikirim lewat HTTPS),
- mengirim header HSTS.

Jika `TRUST_PROXY` lupa diisi, situs tetap jalan, tetapi cookie tidak ditandai
`Secure`. Jangan biarkan kondisi ini untuk pemakaian nyata.

---

## C. VPS + domain + Caddy

Paling stabil untuk jangka panjang. Contoh: VPS 1 vCPU / 1 GB RAM sudah cukup
untuk desa.

### 1. Arahkan domain

Buat DNS `A` record:

```
desa.example.id      -> IP_VPS
www.desa.example.id  -> IP_VPS
```

### 2. Pasang Node.js dan salin aplikasi

```bash
sudo apt update && sudo apt install -y caddy rsync
# Node.js 20 (NodeSource)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

sudo useradd --system --home /var/www/desa --shell /usr/sbin/nologin desa
sudo mkdir -p /var/www/desa
sudo rsync -a --exclude data --exclude uploads ./ /var/www/desa/
sudo mkdir -p /var/www/desa/data /var/www/desa/uploads
sudo chown -R desa:desa /var/www/desa
```

Tidak ada `npm install` — aplikasi hanya memakai modul bawaan Node.

### 3. Jalankan sebagai layanan

Salin `deploy/desa.service` ke `/etc/systemd/system/desa.service`, sesuaikan
`WorkingDirectory` dan `PUBLIC_URL`, lalu:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now desa
sudo systemctl status desa
curl -I http://127.0.0.1:3000
```

### 4. Aktifkan HTTPS dengan Caddy

Salin `deploy/Caddyfile` ke `/etc/caddy/Caddyfile`, ganti domainnya, lalu:

```bash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Caddy otomatis mengambil sertifikat Let's Encrypt dan memperbaruinya sendiri.
Port `3000` tidak perlu dibuka ke internet; cukup `80` dan `443`.

```bash
sudo ufw allow 80,443/tcp
sudo ufw enable
```

### 5. Perbarui aplikasi

```bash
sudo rsync -a --delete --exclude data --exclude uploads ./ /var/www/desa/
sudo systemctl restart desa
```

Folder `data/` dan `uploads/` sengaja tidak ditimpa agar data warga aman.

---

## D. Jaringan kantor (LAN) untuk staff

Hanya untuk perangkat yang terhubung Wi-Fi/kabel kantor desa. **Warga di luar
kantor tidak bisa memakai cara ini.**

```powershell
cd C:\Desa
npm run start:lan
```

Cari IP komputer:

```powershell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' }
```

Buka dari HP/laptop lain: `http://192.168.x.x:3000`.

Izinkan Node.js di Windows Firewall saat diminta (jaringan **Privat**).

Sebaiknya data warga tetap diunggah lewat alamat HTTPS publik (skenario A/B),
bukan lewat LAN, agar tidak ada data pribadi yang berjalan tanpa enkripsi di
jaringan bersama.

---

## Checklist sebelum dipakai warga

- [ ] **Ganti kata sandi admin.** Hentikan server, lalu:

  ```bash
  npm run set-password -- admin "KataSandiBaruYangPanjang"
  ```

  Minimal 10 karakter. Jangan pakai `desa2026` di produksi.

- [ ] **Buka lewat `https://`**, bukan `http://`. Periksa ikon gembok di browser.
- [ ] **Uji dari HP dengan data seluler** (bukan Wi-Fi kantor): buka beranda,
      kirim satu permohonan helpdesk percobaan, lalu cek status dengan nomor
      tiket + 4 digit NIK terakhir.
- [ ] **Uji login staff** dan pastikan cookie sesi bertahan setelah refresh.
- [ ] **Backup rutin** `data/` dan `uploads/`:

  ```bash
  # cron harian pukul 23.00
  0 23 * * * rsync -a /var/www/desa/data /var/www/desa/uploads /backup/desa/
  ```

  Simpan salinan di tempat lain (flashdisk/cloud), bukan hanya di server yang sama.
- [ ] **Bersihkan berkas lama.** Dokumen KTP/KK/akta sebaiknya dihapus setelah
      permohonan selesai dan tidak lagi diperlukan. Data pribadi tidak boleh
      disimpan lebih lama dari keperluan layanan.
- [ ] **Siapkan teks persetujuan** di halaman helpdesk: tujuan pengumpulan data,
      siapa yang bisa melihat, dan berapa lama disimpan (UU PDP No. 27/2022).
- [ ] **Batasi akses admin.** Hanya staff tertentu yang memegang akun. Satu akun
      per orang, jangan berbagi kata sandi.

---

## Perawatan

| Kebutuhan | Perintah |
|---|---|
| Lihat log (systemd) | `sudo journalctl -u desa -f` |
| Restart aplikasi | `sudo systemctl restart desa` |
| Restart Caddy | `sudo systemctl reload caddy` |
| Cek status tunnel | `sudo systemctl status cloudflared` |
| Ukuran data | `du -sh /var/www/desa/data /var/www/desa/uploads` |

---

## Jika ada masalah

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| Login berhasil tetapi langsung logout | Cookie `Secure` + situs dibuka lewat `http://` | Buka lewat `https://` |
| `502 Bad Gateway` | Aplikasi mati atau port salah | `systemctl status desa`, cek `PORT` |
| Sertifikat tidak terbit | DNS belum mengarah ke server, port 80 tertutup | Cek DNS, `ufw status`, log Caddy |
| Unggahan gagal | Berkas > 5 MB | Kompres PDF/foto, atau naikkan batas di `server.js` dan Caddy |
| Peta tidak tampil | Perangkat tanpa internet | Peta memerlukan koneksi internet |
| Semua warga terlihat satu IP | `TRUST_PROXY` belum aktif | Set `TRUST_PROXY=1` |
| Data hilang setelah update | Folder `data/`/`uploads/` tertimpa | Gunakan `rsync --exclude data --exclude uploads` |

---

## Catatan keamanan

- Aplikasi **tidak menyajikan** dokumen helpdesk secara publik. Berkas hanya
  bisa diunduh staff yang sudah login.
- Sesi login ditandatangani HMAC dan kedaluwarsa setelah 8 jam.
- Percobaan login dibatasi per IP.
- Jangan pernah membuka port `3000` langsung ke internet tanpa proxy HTTPS.
- Simpan `data/.secret` (kunci sesi) dan `data/db.json` dengan izin terbatas:
  `chmod 600 data/.secret data/db.json`.
