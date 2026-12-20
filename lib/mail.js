'use strict';

require('./env');

/**
 * Pengirim email notifikasi memakai Resend API. Kunci tidak pernah dikirim ke
 * browser dan tidak dicetak ke log. RESEND_API_URL hanya untuk keperluan uji
 * lokal; produksi memakai https://api.resend.com/emails.
 */
const API_KEY = String(process.env.RESEND_API_KEY || '').trim();
const API_URL = String(process.env.RESEND_API_URL || 'https://api.resend.com/emails').trim();
const MAIL_FROM = String(
  process.env.MAIL_FROM || 'Desa Samudra Jaya <onboarding@resend.dev>'
).trim();

function isConfigured() {
  return Boolean(API_KEY);
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function completionMail({ to, nama, ticket, jenis, link, note, villageName, publicUrl }) {
  const subject = `Dokumen ${ticket} sudah selesai — ${villageName}`;
  const catatan = String(note || '').trim();
  const cekStatus = publicUrl ? `${publicUrl.replace(/\/+$/, '')}/helpdesk#cek-status` : '';

  const text = [
    `Yth. ${nama},`,
    '',
    `Dokumen hasil penyelesaian data warga untuk permohonan ${ticket} (${jenis}) sudah selesai dan dapat diunduh.`,
    '',
    link ? `Unduh dokumen: ${link}` : 'Dokumen dapat dilihat melalui halaman cek status tiket.',
    link ? 'Tautan unduh berlaku selama 7 hari.' : '',
    '',
    catatan ? `Catatan petugas: ${catatan}` : '',
    cekStatus
      ? `Anda juga dapat mengecek status di ${cekStatus} dengan nomor tiket dan 4 digit terakhir NIK.`
      : '',
    '',
    `Salam,`,
    `Pemerintah ${villageName}`
  ]
    .filter((line) => line !== '')
    .join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#17324d">
      <p>Yth. <strong>${escapeHtml(nama)}</strong>,</p>
      <p>Dokumen hasil penyelesaian data warga untuk permohonan <strong>${escapeHtml(ticket)}</strong>
      (${escapeHtml(jenis)}) sudah selesai dan dapat diunduh.</p>
      ${link ? `<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:10px 18px;border-radius:10px;background:#1565a8;color:#fff;text-decoration:none;font-weight:bold">Unduh dokumen</a></p><p style="font-size:13px;color:#667">Tautan unduh berlaku selama 7 hari.</p>` : ''}
      ${catatan ? `<p><strong>Catatan petugas:</strong> ${escapeHtml(catatan)}</p>` : ''}
      ${cekStatus ? `<p style="font-size:13px;color:#667">Cek status di <a href="${escapeHtml(cekStatus)}">${escapeHtml(cekStatus)}</a> dengan nomor tiket dan 4 digit terakhir NIK.</p>` : ''}
      <p>Salam,<br>Pemerintah ${escapeHtml(villageName)}</p>
    </div>`;

  return { to, subject, text, html };
}

async function sendMail({ to, subject, text, html }) {
  if (!isConfigured()) {
    return { ok: false, skipped: true, error: 'RESEND_API_KEY belum diatur.' };
  }

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ from: MAIL_FROM, to, subject, text, html })
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = payload?.message || payload?.error?.message || `Email ditolak (${response.status}).`;
      console.warn('[mail] pengiriman gagal:', message);
      return { ok: false, error: message };
    }
    return { ok: true, id: payload.id || null };
  } catch (error) {
    console.warn('[mail] pengiriman gagal:', error.message);
    return { ok: false, error: 'Layanan email sedang tidak tersedia.' };
  }
}

module.exports = { isConfigured, completionMail, sendMail };
