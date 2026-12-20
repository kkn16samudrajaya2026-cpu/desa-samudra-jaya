# Website Desa Samudra Jaya

Website resmi pemerintah desa dengan halaman publik, helpdesk verifikasi data warga, dan panel staff untuk mengelola konten serta data kependudukan.

Aplikasi ini **tanpa dependensi eksternal** — hanya memakai modul bawaan Node.js. Tidak perlu `npm install`.

## Online 24/7 dengan Vercel (disarankan)

Website ini sudah disiapkan untuk dijalankan di **Vercel** (serverless), dengan:

- **Supabase** — menyimpan data desa, berita, akun staff, dan permohonan helpdesk.
- **Cloudinary** — menyimpan gambar berita dan dokumen KTP/KK (privat).
- **GitHub** — sumber kode yang terhubung otomatis ke Vercel.

Panduan lengkap langkah demi langkah: **[DEPLOY-VERCEL.md](DEPLOY-VERCEL.md)**.

> Vercel dan Supabase punya paket gratis. Cloudinary gratis 25 credits/bulan.
> Vercel Hobby ditujukan untuk proyek non-komersial; untuk website resmi desa,
> tinjau ketentuan Vercel sebelum dipakai jangka panjang.

## Menjalankan secara lokal

```bash
node server.js
```

Buka **http://127.0.0.1:3000**. Tanpa variabel Supabase/Cloudinary, aplikasi
memakai `data/db.json` dan folder `uploads/` di komputer ini.

Agar bisa dibuka dari HP/laptop lain di jaringan kantor yang sama:

```bash
npm run start:lan
```

Lalu buka `http://<IP-komputer>:3000` dari perangkat lain.

Untuk alamat publik HTTPS **sementara tanpa domain**:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start-public.ps1
```

Alamat `https://....trycloudflare.com` akan tampil di jendela dan bisa langsung
dibuka dari HP. Alamat berubah setiap skrip dijalankan ulang; komputer harus
tetap menyala. Untuk domain permanen, ikuti **[DEPLOY.md](DEPLOY.md)**.

Opsional, jalankan mode pengembangan dengan auto-restart:

```bash
npm run dev
```

Variabel lingkungan yang didukung:

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `PORT` | `3000` | Port server |
| `HOST` | `127.0.0.1` | Alamat bind server |
| `TRUST_PROXY` | mati | Isi `1` bila di belakang Caddy/Cloudflare Tunnel; mengaktifkan cookie `Secure`, HSTS, dan IP asli warga |
| `PUBLIC_URL` | – | Alamat publik, mis. `https://desa.example.id` |
| `SUPABASE_URL` | – | URL project Supabase (wajib di Vercel) |
| `SUPABASE_SERVICE_ROLE_KEY` | – | Service role key Supabase (rahasia, hanya server) |
| `SESSION_SECRET` | – | Kunci sesi minimal 32 karakter (wajib di Vercel) |
| `ADMIN_INITIAL_PASSWORD` | – | Kata sandi admin saat data awal dibuat di Supabase |
| `CLOUDINARY_CLOUD_NAME` | – | Cloud name Cloudinary |
| `CLOUDINARY_API_KEY` | – | API key Cloudinary |
| `CLOUDINARY_API_SECRET` | – | API secret Cloudinary (rahasia) |
| `CLOUDINARY_FOLDER` | `desa-samudra-jaya` | Folder dasar di Cloudinary |
| `RESEND_API_KEY` | – | API key Resend untuk email notifikasi dokumen selesai |
| `MAIL_FROM` | `Desa Samudra Jaya <onboarding@resend.dev>` | Alamat pengirim; domain harus diverifikasi di Resend untuk produksi |
| `FONNTE_TOKEN` | – | Account token Fonnte untuk notifikasi WhatsApp dokumen selesai |
| `FONNTE_API_URL` | `https://api.fonnte.com/send` | Khusus uji lokal dengan server tiruan |

Salin `.env.example` menjadi `.env` untuk pengembangan lokal. Jangan commit `.env`.

Notifikasi **email dan WhatsApp** helpdesk dikirim otomatis ketika staff menyimpan permohonan sebagai **Selesai** dan file hasil sudah diunggah. Warga wajib mengisi email dan nomor WhatsApp saat mengajukan permohonan. Tautan unduh dalam email berlaku 7 hari dan juga tersedia di halaman **Cek status tiket**; pesan WhatsApp berisi catatan petugas dan tautan cek status. Status pengiriman tiap kanal tersimpan terpisah (`notifiedAt` dan `waNotifiedAt`) dan direset bila file hasil diganti, sehingga pesan tidak terkirim dua kali untuk berkas yang sama.

Untuk WhatsApp, selain `FONNTE_TOKEN`, satu device harus terhubung di **Fonnte → Device** (scan QR memakai nomor pengirim). Akun trial Fonnte umumnya hanya bisa mengirim ke nomor yang terdaftar; untuk pengiriman ke semua warga, gunakan paket/device yang sesuai.

## Akun staff awal

| Nama pengguna | Kata sandi |
| --- | --- |
| `admin` | `desa2026` (lokal) |

Di Vercel, kata sandi awal diambil dari `ADMIN_INITIAL_PASSWORD`. Masuk melalui
**/login**, lalu **segera ganti kata sandi**:

```bash
npm run set-password -- admin "KataSandiBaruYangPanjang"
```

Untuk data di Supabase, isi `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` di
`.env` terlebih dahulu. Hentikan server lokal agar perubahan tidak tertimpa.

## Halaman

| Rute | Isi |
| --- | --- |
| `/` | Beranda: hero desa, statistik ringkas, layanan, potensi, berita |
| `/profil` | Profil desa: sejarah, visi & misi, geografi, struktur organisasi, fasilitas, arsip berita |
| `/warga` | Informasi warga: total penduduk, jenis kelamin, usia, pendidikan, pekerjaan, sebaran dusun |
| `/helpdesk` | Formulir permohonan verifikasi data + unggah dokumen + cek status tiket |
| `/login` | Login staff desa |
| `/admin` | Panel staff: ringkasan, helpdesk, berita, data warga, pengaturan |

## Fitur

### Halaman publik
- Desain responsif dengan ilustrasi SVG lokal (tanpa aset eksternal selain Google Fonts).
- Data desa diambil dari `GET /api/public` sehingga perubahan dari panel langsung tampil.
- Berita dapat dibuka sebagai dialog artikel.
- Halaman profil menampilkan peta lokasi kantor desa dan wilayah desa (Google Maps).
- Formulir helpdesk memvalidasi NIK (16 digit), nomor WhatsApp, dan dokumen (JPG/PNG/WEBP/PDF maks. 5 MB).
- Setelah mengirim, warga menerima nomor tiket (format `HD-TAHUN-NNNN`) dan dapat mengecek status dengan nomor tiket + 4 digit terakhir NIK.
- Nama pemohon disamarkan pada hasil pengecekan status.

### Panel staff (`/admin`)
- **Ringkasan**: jumlah permohonan per status, permohonan terbaru, berita terbaru, akses cepat.
- **Helpdesk**: filter status, pencarian, detail permohonan, buka dokumen privat, ubah status + catatan, ekspor CSV.
- **Berita**: tambah/edit/hapus, unggah gambar sampul, sematkan sebagai berita utama.
- **Data warga**: angka utama, kelompok usia, pendidikan, pekerjaan, sebaran dusun (baris bisa ditambah/dihapus).
- **Pengaturan**: identitas desa, kontak, narasi profil, visi & misi, sejarah, geografi, batas wilayah, serta tautan dan sematan peta kantor/wilayah desa.
- Sesi login 8 jam, cookie HttpOnly bertanda tangan HMAC.

## Struktur proyek

```
Desa/
├── server.js                 # HTTP server, routing, API, validasi
├── package.json
├── DEPLOY.md                 # panduan HTTPS, Cloudflare Tunnel, VPS, LAN
├── deploy/
│   ├── Caddyfile             # contoh reverse proxy + HTTPS otomatis
│   └── desa.service          # contoh layanan systemd
├── scripts/
│   └── set-password.js       # ganti kata sandi staff
├── lib/
│   ├── auth.js               # PBKDF2 password + sesi HMAC
│   ├── http.js               # parser JSON/multipart, helper respons
│   ├── seed.js               # data awal desa
│   └── store.js              # direktori + penyimpanan JSON
├── public/
│   ├── index.html            # shell SPA publik
│   ├── login.html
│   ├── admin.html
│   └── assets/
│       ├── css/              # style.css, login.css, admin.css
│       ├── js/               # icons.js, app.js, login.js, admin.js
│       └── img/              # logo, favicon, ilustrasi SVG
├── data/                     # dibuat otomatis: db.json + .secret
└── uploads/
    ├── news/                 # gambar berita (publik)
    └── helpdesk/             # dokumen warga (privat)
```

## API ringkas

Publik:

| Metode | Endpoint | Keterangan |
| --- | --- | --- |
| GET | `/api/public` | Data desa, statistik, berita |
| POST | `/api/helpdesk` | Kirim permohonan (multipart) |
| GET | `/api/helpdesk/track?ticket=&nik=` | Cek status (nik = 4 digit terakhir) |
| POST | `/api/login` | Masuk (JSON `{username, password}`) |
| POST | `/api/logout` | Keluar |
| GET | `/api/me` | Staff yang sedang masuk |

Khusus staff (cookie sesi):

| Metode | Endpoint | Keterangan |
| --- | --- | --- |
| GET | `/api/admin/bootstrap` | Semua data panel |
| PATCH | `/api/admin/helpdesk/:id` | Ubah status/catatan |
| GET | `/api/admin/helpdesk.csv` | Ekspor CSV |
| GET | `/api/admin/files/:name` | Buka dokumen helpdesk |
| POST/PUT/DELETE | `/api/admin/news[/:id]` | Kelola berita (multipart) |
| PUT | `/api/admin/stats` | Simpan data warga |
| PUT | `/api/admin/village` | Simpan pengaturan desa |

## Penyimpanan data

- Data disimpan di `data/db.json` (ditulis ulang secara atomik).
- Rahasia sesi di `data/.secret` (dibuat otomatis).
- Dokumen helpdesk **tidak** dapat diakses publik; hanya lewat endpoint staff.
- Ingin mengulang dari data awal? Hapus `data/db.json`, lalu jalankan server lagi. Data di `uploads/` tidak ikut terhapus.

## Keamanan & catatan produksi

- Sebelum dipakai publik, ganti kata sandi staff dengan `npm run set-password -- admin "..."`. Hash kata sandi memakai PBKDF2-SHA256 (120.000 iterasi) dengan salt acak.
- Jalankan di belakang HTTPS (Caddy atau Cloudflare Tunnel). Dengan `TRUST_PROXY=1`, cookie sesi otomatis memakai flag `Secure`, aplikasi mengirim HSTS, dan IP asli warga terbaca untuk rate limit. Lihat **[DEPLOY.md](DEPLOY.md)**.
- Sesi memakai cookie `HttpOnly` + `SameSite=Lax`; token ditandatangani HMAC dan kedaluwarsa setelah 8 jam.
- Rate limit sederhana: login 12 kegagalan / 10 menit per IP, pengajuan helpdesk 8 / jam per IP. Untuk trafik nyata, gunakan reverse proxy/rate limiter yang lebih kuat.
- Validasi unggahan memeriksa tipe MIME dan ukuran, tetapi bukan isi berkas. Pertimbangkan pemindaian antivirus untuk produksi.
- Aplikasi ini tidak memakai database eksternal; cocok untuk demo, prototipe, atau desa dengan trafik kecil. Untuk data kependudukan skala besar, gunakan database yang tepat dan kebijakan retensi data.
- Ganti data contoh (nama desa, pejabat, statistik, berita) melalui panel **Pengaturan** dan **Data Warga**.
- Simpan `data/.secret` dan `data/db.json` dengan izin terbatas (`chmod 600`), dan cadangkan `data/` serta `uploads/` secara rutin.

## Data contoh

Desa Samudra Jaya, Kecamatan Tarumajaya, Kabupaten Bekasi — 4.872 jiwa, 1.489 KK, 24 RT, 6 RW, 3 dusun. Semua nama, berita, dan dokumen dalam proyek ini fiktif dan hanya untuk demonstrasi.
