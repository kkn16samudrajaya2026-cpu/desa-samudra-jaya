'use strict';

require('./env');

let nodemailer;
try {
  nodemailer = require('nodemailer');
} catch (_error) {
  nodemailer = null;
}

/**
 * Pengirim email notifikasi memakai SMTP (mudah untuk Gmail).
 * Kredensial hanya ada di environment variabel server, tidak pernah dikirim ke
 * browser dan tidak dicetak ke log.
 */
const SMTP_HOST = String(process.env.SMTP_HOST || 'smtp.gmail.com').trim();
const SMTP_PORT = Number(process.env.SMTP_PORT || 465);
const SMTP_SECURE =
  String(process.env.SMTP_SECURE || (SMTP_PORT === 465 ? 'true' : 'false')).trim().toLowerCase() !==
  'false';
const SMTP_USER = String(process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
const SMTP_PASS = String(process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();
const MAIL_FROM = String(process.env.MAIL_FROM || SMTP_USER || '').trim();

function isConfigured() {
  return Boolean(nodemailer && SMTP_HOST && SMTP_USER && SMTP_PASS && MAIL_FROM);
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
    'Salam,',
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

let transporter;

function getTransporter() {
  if (transporter) return transporter;
  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_SECURE,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS
    }
  });
  return transporter;
}

async function sendMail({ to, subject, text, html }) {
  if (!isConfigured()) {
    return { ok: false, skipped: true, error: 'SMTP belum dikonfigurasi (isi SMTP_USER dan SMTP_PASS).' };
  }

  try {
    const info = await getTransporter().sendMail({
      from: MAIL_FROM.includes('<') ? MAIL_FROM : `Desa Samudra Jaya <${MAIL_FROM}>`,
      to,
      subject,
      text,
      html
    });
    return { ok: true, id: info.messageId || null };
  } catch (error) {
    console.warn('[mail] pengiriman gagal:', error.message);
    const message = /Invalid login|Username and Password not accepted|EAUTH/i.test(
      String(error && error.message)
    )
      ? 'Login SMTP gagal. Pastikan SMTP_USER benar dan SMTP_PASS memakai App Password Gmail.'
      : 'Layanan email sedang tidak tersedia.';
    return { ok: false, error: message };
  }
}

module.exports = { isConfigured, completionMail, sendMail };
