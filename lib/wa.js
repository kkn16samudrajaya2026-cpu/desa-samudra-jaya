'use strict';

require('./env');

/**
 * Notifikasi WhatsApp memakai API Fonnte. Token hanya ada di environment
 * variabel server dan tidak pernah dikirim ke browser atau dicetak ke log.
 * FONNTE_API_URL hanya untuk uji lokal dengan server tiruan.
 */
const TOKEN = String(process.env.FONNTE_TOKEN || '').trim();
const API_URL = String(
  process.env.FONNTE_API_URL || 'https://api.fonnte.com/send'
).trim();

function isConfigured() {
  return Boolean(TOKEN);
}

/** Nomor warga disimpan sebagai digit; Fonnte memakai format internasional 62. */
function normalizePhone(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('620')) digits = `62${digits.slice(3)}`;
  else if (digits.startsWith('0')) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith('8')) digits = `62${digits}`;
  return /^62\d{8,13}$/.test(digits) ? digits : '';
}

function completionMessage({ nama, ticket, jenis, link, note, villageName, publicUrl }) {
  const cekStatus = publicUrl
    ? `${publicUrl.replace(/\/+$/, '')}/helpdesk#cek-status`
    : '';
  const catatan = String(note || '').trim();

  return [
    `Yth. ${nama},`,
    '',
    `Dokumen hasil layanan ${jenis} untuk permohonan ${ticket} sudah selesai dan siap diunduh.`,
    '',
    link ? `Unduh dokumen (berlaku 7 hari): ${link}` : '',
    catatan ? `Catatan petugas: ${catatan}` : '',
    cekStatus
      ? `Cek status tiket: ${cekStatus} (memakai nomor tiket dan 4 digit terakhir NIK).`
      : '',
    '',
    `Salam,`,
    `Pemerintah ${villageName}`
  ]
    .filter((line) => line !== '')
    .join('\n');
}

async function sendText({ to, message }) {
  const target = normalizePhone(to);
  if (!isConfigured()) {
    return { ok: false, skipped: true, error: 'FONNTE_TOKEN belum diatur.' };
  }
  if (!target) {
    return { ok: false, error: 'Nomor WhatsApp warga tidak valid.' };
  }

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: TOKEN,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ target, message, countryCode: '62' })
    });
    const payload = await response.json().catch(() => ({}));
    const succeeded =
      response.ok && payload.status !== false && payload.error !== true;
    if (!succeeded) {
      const reason =
        payload.reason || payload.message || `WhatsApp ditolak (${response.status}).`;
      const text = Array.isArray(reason) ? reason.join(' ') : String(reason);
      console.warn('[wa] pengiriman gagal:', text);
      return { ok: false, error: text };
    }
    return { ok: true, id: payload.id || payload.messageId || null };
  } catch (error) {
    console.warn('[wa] pengiriman gagal:', error.message);
    return { ok: false, error: 'Layanan WhatsApp sedang tidak tersedia.' };
  }
}

module.exports = { isConfigured, normalizePhone, completionMessage, sendText };
