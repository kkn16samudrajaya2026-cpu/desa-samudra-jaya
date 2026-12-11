# Deploy Website Desa Samudra Jaya ke Vercel

Panduan ini membuat website tetap online **24 jam** walaupun laptop kantor mati.

Arsitektur:

```
Warga / Staff
      │ HTTPS
      ▼
   Vercel  ──►  Supabase (data desa, berita, akun, helpdesk)
      │
      └────────►  Cloudinary (gambar berita, dokumen KTP/KK privat)
```

- **Vercel** menjalankan fungsi API dan menyajikan halaman statis.
- **Supabase** menyimpan seluruh data (Vercel tidak punya disk permanen).
- **Cloudinary** menyimpan berkas. Dokumen helpdesk bertipe *authenticated*,
  hanya bisa dibuka lewat tautan bertanda tangan yang dibuat server (berlaku 1 jam).
- **GitHub** menyimpan kode; setiap push otomatis deploy ulang di Vercel.

---

## 1. Siapkan Supabase (database)

1. Buat akun gratis di <https://supabase.com> lalu **New project**.
   - Region: **Southeast Asia (Singapore)** agar cepat dari Indonesia.
   - Simpan *database password* di tempat aman.
2. Setelah project jadi, buka **SQL Editor**, tempel isi
   [`supabase/schema.sql`](supabase/schema.sql), lalu **Run**.
3. Buka **Project Settings > API**. Catat:
   - **Project URL** → `SUPABASE_URL`
   - **service_role secret** → `SUPABASE_SERVICE_ROLE_KEY`

> Gunakan **service_role**, bukan `anon`. Kunci ini hanya disimpan di server
> Vercel dan tidak pernah dikirim ke browser. Jangan pernah commit ke GitHub.

---

## 2. Siapkan Cloudinary (berkas)

1. Daftar gratis di <https://cloudinary.com>.
2. Buka **Dashboard**, catat:
   - **Cloud name** → `CLOUDINARY_CLOUD_NAME`
   - **API Key** → `CLOUDINARY_API_KEY`
   - **API Secret** → `CLOUDINARY_API_SECRET`

Tidak perlu membuat upload preset. Server membuat tanda tangan unggah
sementara untuk setiap berkas, sehingga API secret tidak pernah bocor ke browser.

Folder yang dipakai:

- `desa-samudra-jaya/news/` — gambar berita (publik)
- `desa-samudra-jaya/helpdesk/` — KTP/KK/PDF (authenticated/privat)

> Jika nanti dokumen PDF tidak bisa dibuka, buka **Cloudinary > Settings >
> Security** dan aktifkan **Allow delivery of PDF and ZIP files**. Ini hanya
> berlaku untuk akun Cloudinary baru; gambar tetap berfungsi tanpa pengaturan ini.

---

## 3. Buat kunci sesi dan kata sandi awal

Di komputer, jalankan:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Salin hasilnya ke `SESSION_SECRET`.

Tentukan juga `ADMIN_INITIAL_PASSWORD` (minimal 10 karakter, jangan `desa2026`).
Nilai ini dipakai **hanya saat data awal dibuat**. Segera ganti setelah login
pertama (lihat langkah 6).

---

## 4. Unggah kode ke GitHub

Dari folder `C:\Desa`:

```powershell
git init
git add .
git commit -m "Website Desa Samudra Jaya siap deploy"
git branch -M main
git remote add origin https://github.com/USERNAME/desa-samudra-jaya.git
git push -u origin main
```

Buat repository kosong dulu di GitHub (jangan centang “Add README”).

File `.gitignore` sudah mengecualikan:

- `data/` dan `uploads/` (data lokal/rahasia)
- `.env`
- `tools/` (cloudflared)
- `node_modules/`

---

## 5. Deploy di Vercel

1. Buat akun di <https://vercel.com> dan hubungkan akun GitHub.
2. **Add New > Project**, pilih repository `desa-samudra-jaya`.
3. Framework Preset: **Other**. Root Directory: biarkan kosong.
   Build Command dan Output Directory tidak perlu diisi; `vercel.json` sudah
   mengatur output `public`, fungsi API di `api/[...all].js`, dan region
   **Singapore (`sin1`)** agar dekat dengan Supabase.
4. Buka **Environment Variables**, isi:

| Nama | Nilai |
|---|---|
| `SUPABASE_URL` | Project URL Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role secret |
| `SESSION_SECRET` | hasil langkah 3 |
| `ADMIN_INITIAL_PASSWORD` | kata sandi admin awal |
| `CLOUDINARY_CLOUD_NAME` | cloud name |
| `CLOUDINARY_API_KEY` | API key |
| `CLOUDINARY_API_SECRET` | API secret |
| `CLOUDINARY_FOLDER` | `desa-samudra-jaya` (opsional) |

5. Klik **Deploy**. Setelah selesai, buka alamat `https://nama-project.vercel.app`.

Halaman pertama yang dibuka akan membuat data awal di Supabase menggunakan
`ADMIN_INITIAL_PASSWORD`.

---

## 6. Login dan amankan akun

1. Buka `https://nama-project.vercel.app/login`.
2. Masuk dengan `admin` + `ADMIN_INITIAL_PASSWORD`.
3. Ganti kata sandi dari komputer (butuh `.env` berisi kredensial Supabase):

```powershell
# di folder proyek, buat .env dari .env.example lalu isi Supabase
npm run set-password -- admin "KataSandiBaruYangSangatKuat"
```

4. Setelah berhasil, hapus `ADMIN_INITIAL_PASSWORD` dari Environment Variables
   Vercel (opsional, tetapi disarankan) lalu **Redeploy**.

> Jangan bagikan akun. Satu akun per staff. Sesi login berlaku 8 jam.

---

## 7. Domain

Vercel otomatis memberi alamat gratis:

```
https://nama-project.vercel.app
```

Alamat ini **permanen** selama project Vercel tidak dihapus, dan tetap online
walau laptop mati.

Untuk domain sendiri:

1. **Domain resmi desa (`*.desa.id`) — gratis.**
   Ajukan lewat **Diskominfo Kabupaten Bekasi** atau PANDI. Perlu surat
   permohonan dari kepala desa dan data organisasi. Contoh:
   `samudrajaya.desa.id`.
2. **Domain berbayar cepat** (`.my.id`, `.id`): beli di registrar seperti
   Rumahweb, Domainesia, atau Niagahar. Harga `.my.id` puluhan ribu rupiah/tahun.
3. Setelah punya domain, di Vercel buka **Project > Settings > Domains**,
   tambahkan domain, lalu ikuti petunjuk DNS (biasanya `A` ke `76.76.21.21`
   atau `CNAME` ke `cname.vercel-dns.com`).
4. HTTPS diterbitkan otomatis oleh Vercel.

> Vercel tidak bisa membeli/mendaftarkan domain. Yang gratis dari Vercel adalah
> subdomain `*.vercel.app`. Domain `.desa.id` harus diajukan oleh desa.

---

## 8. Alur data

### Helpdesk warga

1. Warga mengisi formulir dan memilih berkas.
2. Browser meminta tanda tangan ke `/api/uploads/sign`.
3. Browser mengunggah **langsung ke Cloudinary** (melewati batas 4,5 MB Vercel).
4. Browser mengirim data + ID berkas ke `/api/helpdesk`.
5. Server memverifikasi berkas ke Cloudinary (folder, tipe privat, ukuran, format).
6. Staff membuka dokumen lewat `/api/admin/helpdesk/:id/file`; server membuat
   tautan unduhan bertanda tangan yang berlaku 1 jam.

### Berita

1. Staff memilih gambar; browser mengunggah langsung ke Cloudinary (folder news).
2. Server menyimpan URL gambar dan `public_id` untuk keperluan hapus/ganti.

---

## 9. Batas paket gratis

| Layanan | Paket gratis | Catatan |
|---|---|---|
| Vercel Hobby | 100 GB bandwidth/bulan, fungsi 10 detik (dinaikkan ke 30 detik di `vercel.json`) | Ditujukan untuk proyek non-komersial. Untuk website resmi desa, tinjau ketentuan Vercel. |
| Supabase | 500 MB database, 1 project aktif | Data desa berupa JSON kecil; sangat cukup. |
| Cloudinary | 25 credits/bulan | Cukup untuk puluhan gambar berita dan dokumen warga. |

Jika nanti ramai, Supabase/Cloudinary bisa dinaikkan tanpa mengubah kode.

---

## 10. Perawatan

- **Backup data**: Supabase > Database > Backups, atau ekspor tabel
  `desa_data` secara berkala.
- **Hapus dokumen lama**: buka Cloudinary > Media Library > folder
  `desa-samudra-jaya/helpdesk`, hapus berkas yang sudah selesai diproses.
- **Update kode**: `git push`; Vercel otomatis deploy ulang.
- **Ganti kata sandi**: `npm run set-password -- admin "..."` dengan `.env`
  berisi kredensial Supabase.
- **Cek error**: Vercel > Project > Logs (Functions) dan Supabase > Logs.

---

## 11. Jika ada masalah

| Gejala | Penyebab | Solusi |
|---|---|---|
| Halaman 500 / “Terjadi kesalahan pada server” | Env Supabase/`ADMIN_INITIAL_PASSWORD` belum diisi | Lengkapi Environment Variables, redeploy |
| `Supabase (404)` | Tabel `desa_data` belum dibuat | Jalankan `supabase/schema.sql` |
| Login berhasil lalu logout sendiri | `SESSION_SECRET` berubah / tidak diisi | Isi nilai tetap minimal 32 karakter, redeploy |
| Unggah gagal `401` / `Invalid signature` | API key/secret Cloudinary salah | Periksa ketiga variabel Cloudinary |
| `413 Payload Too Large` | Berkas dikirim lewat Vercel, bukan langsung ke Cloudinary | Pastikan `/api/config` mengembalikan `cloudinary` dan browser mengunggah langsung |
| Dokumen helpdesk tidak bisa dibuka | Berkas bukan tipe authenticated / sudah dihapus | Cek folder Cloudinary dan log fungsi |
| PDF helpdesk `403` / gagal diunduh | Delivery PDF dinonaktifkan di Cloudinary | Cloudinary > Settings > Security > aktifkan **Allow delivery of PDF and ZIP files** |
| Data berubah bersamaan | Dua staff menyimpan hampir bersamaan | Muat ulang halaman lalu simpan lagi (sistem menolak bentrok) |

---

## 12. Pengembangan lokal

Tanpa `.env`, aplikasi tetap memakai `data/db.json` dan `uploads/`:

```powershell
node server.js
```

Dengan `.env` berisi Supabase + Cloudinary, `node server.js` akan memakai
layanan cloud yang sama dengan produksi. **Hati-hati**: perubahan lokal langsung
mengubah data produksi. Untuk eksperimen, gunakan project Supabase terpisah.

Untuk meniru lingkungan Vercel secara lokal:

```powershell
npx vercel dev
```

Perintah ini membutuhkan Vercel CLI dan login akun Vercel.
