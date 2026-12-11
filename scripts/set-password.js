'use strict';

/**
 * Mengganti kata sandi akun staff desa.
 *
 * Pemakaian lokal:
 *   node scripts/set-password.js <username> <kata-sandi-baru>
 *
 * Untuk data di Supabase (produksi Vercel), isi dulu SUPABASE_URL dan
 * SUPABASE_SERVICE_ROLE_KEY di .env, lalu jalankan perintah yang sama.
 */

require('../lib/env');
const { loadDb, saveDb, REMOTE } = require('../lib/store');
const { hashPassword } = require('../lib/auth');

const [username, password] = process.argv.slice(2);

if (!username || !password) {
  console.error('Pemakaian: node scripts/set-password.js <username> <kata-sandi-baru>');
  process.exit(1);
}

if (password.length < 10) {
  console.error('Kata sandi minimal 10 karakter.');
  process.exit(1);
}

(async () => {
  const db = await loadDb();
  const staff = db.staff.find((s) => s.username.toLowerCase() === username.trim().toLowerCase());

  if (!staff) {
    console.error(
      `Akun "${username}" tidak ditemukan. Akun tersedia: ${db.staff.map((s) => s.username).join(', ')}`
    );
    process.exit(1);
  }

  staff.password = hashPassword(password);
  await saveDb(db);

  console.log(`Kata sandi untuk "${staff.username}" berhasil diperbarui.`);
  if (REMOTE) console.log('Perubahan tersimpan di Supabase.');
})().catch((error) => {
  console.error('Gagal mengganti kata sandi:', error.message);
  process.exit(1);
});
