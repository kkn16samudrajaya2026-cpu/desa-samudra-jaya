'use strict';

const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');

const {
  PUBLIC_DIR,
  NEWS_UPLOAD_DIR,
  HELPDESK_UPLOAD_DIR,
  REMOTE,
  loadDb,
  saveDb,
  getSecret
} = require('./lib/store');
const { verifyPassword, createSession, readSession } = require('./lib/auth');
const {
  isConfigured: cloudinaryReady,
  publicConfig: cloudinaryPublicConfig,
  createUploadSignature,
  verifyUploadedAsset,
  privateDownloadUrl,
  deleteAsset: deleteCloudinaryAsset
} = require('./lib/cloudinary');
const {
  httpError,
  sendJson,
  sendText,
  parseCookies,
  readJson,
  readMultipart,
  field,
  filePart
} = require('./lib/http');
const {
  isConfigured: mailConfigured,
  completionMail,
  sendMail
} = require('./lib/mail');
const {
  isConfigured: waConfigured,
  completionMessage,
  sendText: sendWaText
} = require('./lib/wa');

function argValue(flag) {
  const index = process.argv.indexOf(flag);
  return index > -1 ? process.argv[index + 1] : '';
}

const PORT = Number(argValue('--port') || process.env.PORT) || 3000;
const HOST = argValue('--host') || process.env.HOST || '127.0.0.1';
// Aktifkan hanya jika server berada di belakang reverse proxy tepercaya
// (Caddy, Nginx, Cloudflare Tunnel, Vercel). Jangan aktifkan bila port terbuka langsung.
const TRUST_PROXY =
  /^(1|true|yes)$/i.test(String(process.env.TRUST_PROXY || '')) || Boolean(process.env.VERCEL);
const PUBLIC_URL = String(
  process.env.PUBLIC_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : process.env.VERCEL_URL
        ? `https://${process.env.VERCEL_URL}`
        : '')
)
  .trim()
  .replace(/\/+$/, '');
const SESSION_COOKIE = 'desa_session';
const SESSION_TTL = 1000 * 60 * 60 * 8;

const JENIS_LAYANAN = new Set([
  'Verifikasi Data Kependudukan',
  'Perubahan Data Kartu Keluarga',
  'Surat Keterangan Domisili',
  'Verifikasi Data Bantuan Sosial',
  'Akta Kelahiran / Kematian',
  'Lainnya'
]);

const KATEGORI_NEWS = new Set(['Pengumuman', 'Kegiatan', 'Pembangunan', 'Kesehatan']);

const MAX_FILE = 5 * 1024 * 1024;
const MAX_UPLOAD_BODY = MAX_FILE + 1024 * 1024;

const MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf'
};

const EXT_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf'
};

function uploadMime(contentType, fileName) {
  const type = String(contentType || '').toLowerCase().split(';')[0].trim();
  if (MIME_EXT[type]) return type;
  const ext = path.extname(String(fileName || '')).toLowerCase();
  return EXT_MIME[ext] || '';
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};

/* ------------------------------------------------------------------ */
/* Utilitas                                                            */
/* ------------------------------------------------------------------ */

function isSecureRequest(req) {
  if (req.socket && req.socket.encrypted) return true;
  if (!TRUST_PROXY) return false;
  const proto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return proto === 'https';
}

function sessionCookie(req, value, maxAge) {
  const parts = [
    `${SESSION_COOKIE}=${value}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${maxAge}`
  ];
  // Cookie hanya boleh dikirim lewat HTTPS agar token sesi tidak bocor.
  if (isSecureRequest(req)) parts.push('Secure');
  return parts.join('; ');
}

function baseHeaders(extra = {}) {
  return {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    ...extra
  };
}

function getClientIp(req) {
  if (TRUST_PROXY) {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress || 'local';
}

function getStaff(req, db) {
  const cookies = parseCookies(req);
  const session = readSession(cookies[SESSION_COOKIE], getSecret());
  if (!session) return null;
  const staff = db.staff.find((s) => s.username === session.u);
  if (!staff) return null;
  return { username: staff.username, name: staff.name, role: staff.role };
}

function requireStaff(req, db) {
  const staff = getStaff(req, db);
  if (!staff) throw httpError(401, 'Sesi berakhir. Silakan masuk kembali.');
  return staff;
}

function publicVillage(db) {
  return db.village;
}

function sortedNews(db) {
  return [...db.news].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return String(b.date).localeCompare(String(a.date));
  });
}

function sortedHelpdesk(db) {
  return [...db.helpdesk].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

function maskName(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .map((part, index) => (index === 0 ? part : `${part.charAt(0).toUpperCase()}.`))
    .join(' ');
}

/** Tautan unduh dokumen hasil: bertanda tangan dan kedaluwarsa 7 hari. */
function fileToken(item) {
  const payload = Buffer.from(
    JSON.stringify({ id: item.id, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 })
  ).toString('base64url');
  const signature = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function fileTokenId(token) {
  const [payload, signature] = String(token || '').split('.');
  if (!payload || !signature) return null;
  const expected = crypto.createHmac('sha256', getSecret()).update(payload).digest('base64url');
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.id || Number(data.exp) < Date.now()) return null;
    return String(data.id);
  } catch {
    return null;
  }
}

function digits(value) {
  return String(value || '').replace(/\D/g, '');
}

function str(value, max, label, { required = true, min = 0 } = {}) {
  const text = String(value ?? '').trim();
  if (required && !text) throw httpError(400, `${label} wajib diisi.`);
  if (text.length > max) throw httpError(400, `${label} terlalu panjang (maksimal ${max} karakter).`);
  if (required && text.length < min) {
    throw httpError(400, `${label} minimal ${min} karakter.`);
  }
  return text;
}

function cleanName(name) {
  return String(name || 'dokumen')
    .replace(/[^\w.\- ]+/g, '')
    .replace(/\s+/g, '-')
    .slice(-120) || 'dokumen';
}

function saveUpload(part, dir, { allowPdf = true } = {}) {
  if (!part) return null;
  if (part.data.length > MAX_FILE) {
    throw httpError(413, 'Ukuran berkas maksimal 5 MB.');
  }
  const mime = String(part.contentType || '').toLowerCase().split(';')[0].trim();
  const ext = MIME_EXT[mime];
  if (!ext || (!allowPdf && ext === '.pdf')) {
    throw httpError(415, 'Format berkas harus JPG, PNG, WEBP, atau PDF.');
  }
  const filename = crypto.randomBytes(14).toString('hex') + ext;
  fs.writeFileSync(path.join(dir, filename), part.data);
  return {
    file: filename,
    original: cleanName(part.filename),
    size: part.data.length,
    mime
  };
}

function removeUpload(dir, filename) {
  if (!filename) return;
  const safe = path.basename(String(filename));
  const target = path.join(dir, safe);
  if (!target.startsWith(dir + path.sep)) return;
  fs.promises.unlink(target).catch(() => {});
}

function serveFile(res, absolutePath, { cache = 'no-cache', downloadName = null } = {}) {
  return fs.promises
    .stat(absolutePath)
    .then((stat) => {
      if (!stat.isFile()) throw new Error('not a file');
      const ext = path.extname(absolutePath).toLowerCase();
      const headers = baseHeaders({
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': cache
      });
      if (downloadName) {
        headers['Content-Disposition'] = `inline; filename="${downloadName.replace(/["\\]/g, '')}"`;
      }
      res.writeHead(200, headers);
      fs.createReadStream(absolutePath).pipe(res);
    })
    .catch(() => {
      if (!res.headersSent) sendText(res, 404, 'Berkas tidak ditemukan.');
    });
}

function pageFile(name) {
  return path.join(PUBLIC_DIR, name);
}

function isSafeUploadName(name) {
  return /^[a-f0-9]{20,40}\.(jpg|jpeg|png|webp|pdf)$/i.test(name) || /^contoh-[a-z-]+\.pdf$/.test(name);
}

function cloudFileFromBody(body) {
  const source = body && typeof body === 'object' ? body : {};
  const publicId = String(source.publicId || source.public_id || '').trim();
  if (!publicId) return null;
  const resourceType = String(source.resourceType || source.resource_type || 'image').trim();
  const type = String(source.type || 'upload').trim();
  const format = String(source.format || '').trim().toLowerCase();
  const bytes = Number(source.bytes) || 0;
  const original = cleanName(source.original || source.original_filename || 'dokumen');
  const mime = String(source.mime || source.contentType || '').trim().toLowerCase();
  const secureUrl = String(source.secureUrl || source.secure_url || '').trim();
  return { publicId, resourceType, type, format, bytes, original, mime, secureUrl };
}

async function verifiedCloudFile(body, purpose) {
  const candidate = cloudFileFromBody(body);
  if (!candidate) return null;
  try {
    const verified = await verifyUploadedAsset({
      publicId: candidate.publicId,
      resourceType: candidate.resourceType,
      type: candidate.type,
      purpose
    });
    return {
      ...verified,
      original: candidate.original || verified.original,
      mime: candidate.mime || null
    };
  } catch (error) {
    // Kesalahan verifikasi berkas adalah kesalahan pengguna (format/ukuran/
    // folder), bukan kesalahan server. Tampilkan pesannya ke warga/staff.
    error.expose = true;
    throw error;
  }
}

function storedHelpdeskFile(file) {
  if (!file) return null;
  return {
    publicId: file.publicId,
    resourceType: file.resourceType,
    type: file.type || 'authenticated',
    format: file.format,
    bytes: file.bytes,
    original: file.original,
    mime: file.mime || null
  };
}

async function deleteNewsImage(item) {
  if (!item) return;
  if (item.imagePublicId) {
    await deleteCloudinaryAsset({
      publicId: item.imagePublicId,
      resourceType: item.imageResourceType || 'image',
      type: item.imageType || 'upload'
    });
  } else if (item.image && item.image.startsWith('/uploads/news/')) {
    removeUpload(NEWS_UPLOAD_DIR, item.image.split('/').pop());
  }
}

/* ------------------------------------------------------------------ */
/* Pembatas laju sederhana                                             */
/* ------------------------------------------------------------------ */

const loginAttempts = new Map();
const helpdeskAttempts = new Map();
const uploadAttempts = new Map();

function rateLimit(map, key, { max, windowMs }) {
  const now = Date.now();
  const entry = map.get(key) || { count: 0, resetAt: now + windowMs };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowMs;
  }
  entry.count += 1;
  map.set(key, entry);
  return entry.count <= max;
}

function loginBlocked(key) {
  const entry = loginAttempts.get(key);
  if (!entry) return false;
  if (Date.now() > entry.resetAt) {
    loginAttempts.delete(key);
    return false;
  }
  return entry.count >= 12;
}

function noteLoginFailure(key) {
  const now = Date.now();
  const entry = loginAttempts.get(key) || { count: 0, resetAt: now + 10 * 60 * 1000 };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + 10 * 60 * 1000;
  }
  entry.count += 1;
  loginAttempts.set(key, entry);
}

function helpdeskAllowed(key) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const list = (helpdeskAttempts.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= 8) {
    helpdeskAttempts.set(key, list);
    return false;
  }
  list.push(now);
  helpdeskAttempts.set(key, list);
  return true;
}

/* ------------------------------------------------------------------ */
/* API handler                                                         */
/* ------------------------------------------------------------------ */

async function handleApi(req, res, pathname, url, db) {
  const method = req.method;

  /* ---------------------- Publik ---------------------- */

  if (pathname === '/api/config' && method === 'GET') {
    return sendJson(res, 200, {
      cloudinary: cloudinaryPublicConfig(),
      maxFile: MAX_FILE,
      storage: REMOTE ? 'supabase' : 'lokal',
      email: { configured: mailConfigured() },
      whatsapp: { configured: waConfigured() }
    });
  }

  if (pathname === '/api/public' && method === 'GET') {
    return sendJson(res, 200, {
      village: publicVillage(db),
      stats: db.stats,
      news: sortedNews(db),
      meta: { updatedAt: db.meta.updatedAt }
    });
  }

  if (pathname === '/api/uploads/sign' && method === 'POST') {
    if (!cloudinaryReady()) {
      throw httpError(503, 'Penyimpanan Cloudinary belum dikonfigurasi.');
    }
    const body = await readJson(req);
    const purpose = String(body.purpose || '');
    if (!['helpdesk', 'news', 'hasil'].includes(purpose)) {
      throw httpError(400, 'Tujuan unggahan tidak dikenali.');
    }
    if (purpose === 'news' || purpose === 'hasil') {
      requireStaff(req, db);
    } else if (!rateLimit(uploadAttempts, getClientIp(req), { max: 12, windowMs: 60 * 60 * 1000 })) {
      throw httpError(429, 'Terlalu banyak unggahan. Coba lagi dalam satu jam.');
    }

    const contentType = uploadMime(body.contentType, body.fileName);
    if (!contentType) {
      throw httpError(415, 'Format berkas harus JPG, PNG, WEBP, atau PDF.');
    }

    return sendJson(res, 200, createUploadSignature({ purpose, contentType }));
  }

  if (pathname === '/api/helpdesk/track' && method === 'GET') {
    const ticket = String(url.searchParams.get('ticket') || '').trim().toUpperCase();
    const nik = digits(url.searchParams.get('nik'));
    if (!ticket || nik.length !== 4) {
      throw httpError(400, 'Isi nomor tiket dan 4 digit terakhir NIK.');
    }
    const item = db.helpdesk.find((h) => h.ticket.toUpperCase() === ticket);
    if (!item || !digits(item.nik).endsWith(nik)) {
      throw httpError(404, 'Permohonan tidak ditemukan. Periksa kembali nomor tiket dan 4 digit terakhir NIK.');
    }
    return sendJson(res, 200, {
      ticket: item.ticket,
      nama: maskName(item.nama),
      jenis: item.jenis,
      status: item.status,
      note: item.note,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      hasHasil: Boolean(item.hasilRef),
      hasilName: item.hasilRef?.original || item.hasilOriginal || null,
      hasilUrl: item.hasilRef
        ? `/api/helpdesk/hasil?token=${encodeURIComponent(fileToken(item))}`
        : null,
      notifiedAt: item.notifiedAt || null
    });
  }

  if (pathname === '/api/helpdesk/hasil' && method === 'GET') {
    const id = fileTokenId(url.searchParams.get('token'));
    const item = id ? db.helpdesk.find((h) => h.id === id) : null;
    if (!item || !item.hasilRef) {
      throw httpError(404, 'Dokumen tidak ditemukan atau tautan sudah kedaluwarsa.');
    }
    const location = privateDownloadUrl({
      publicId: item.hasilRef.publicId,
      format: item.hasilRef.format,
      resourceType: item.hasilRef.resourceType,
      type: item.hasilRef.type || 'authenticated',
      attachment: true
    });
    res.writeHead(302, baseHeaders({ Location: location, 'Cache-Control': 'no-store' }));
    return res.end();
  }

  if (pathname === '/api/helpdesk' && method === 'POST') {
    if (!helpdeskAllowed(getClientIp(req))) {
      throw httpError(429, 'Terlalu banyak pengajuan. Coba lagi dalam satu jam.');
    }

    const contentType = String(req.headers['content-type'] || '');
    const isJson = contentType.includes('application/json');
    let nama;
    let nik;
    let telepon;
    let email;
    let alamat;
    let jenis;
    let pesan;
    let setuju;
    let dokumen = null;

    if (isJson) {
      const body = await readJson(req);
      nama = str(body.nama, 80, 'Nama lengkap', { min: 3 });
      nik = digits(body.nik);
      telepon = digits(body.telepon);
      email = str(body.email, 120, 'Email', { min: 5 });
      alamat = str(body.alamat, 200, 'Alamat', { min: 5 });
      jenis = str(body.jenis, 80, 'Jenis layanan');
      pesan = str(body.pesan, 1000, 'Detail kebutuhan', { min: 10 });
      setuju = body.setuju === true || body.setuju === 'true';
      dokumen = await verifiedCloudFile(body.file, 'helpdesk');
    } else {
      if (REMOTE) {
        throw httpError(400, 'Unggahan berkas harus melalui Cloudinary.');
      }
      const parts = await readMultipart(req, MAX_UPLOAD_BODY);
      nama = str(field(parts, 'nama'), 80, 'Nama lengkap', { min: 3 });
      nik = digits(field(parts, 'nik'));
      telepon = digits(field(parts, 'telepon'));
      email = str(field(parts, 'email'), 120, 'Email', { min: 5 });
      alamat = str(field(parts, 'alamat'), 200, 'Alamat', { min: 5 });
      jenis = str(field(parts, 'jenis'), 80, 'Jenis layanan');
      pesan = str(field(parts, 'pesan'), 1000, 'Detail kebutuhan', { min: 10 });
      setuju = field(parts, 'setuju') === 'true';

      const saved = saveUpload(filePart(parts, 'dokumen'), HELPDESK_UPLOAD_DIR);
      if (saved) {
        dokumen = {
          file: saved.file,
          original: saved.original,
          bytes: saved.size,
          legacy: true
        };
      }
    }

    try {
      if (nik.length !== 16) throw httpError(400, 'NIK harus terdiri dari 16 digit.');
      if (telepon.length < 9 || telepon.length > 15) {
        throw httpError(400, 'Nomor WhatsApp tidak valid.');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw httpError(400, 'Alamat email tidak valid.');
      }
      if (!JENIS_LAYANAN.has(jenis)) throw httpError(400, 'Jenis layanan tidak dikenali.');
      if (!setuju) throw httpError(400, 'Persetujuan penggunaan data wajib dicentang.');
    } catch (error) {
      // Jangan tinggalkan berkas yatim di Cloudinary bila data form tidak valid.
      if (dokumen && dokumen.publicId) {
        await deleteCloudinaryAsset({
          publicId: dokumen.publicId,
          resourceType: dokumen.resourceType,
          type: dokumen.type
        });
      }
      throw error;
    }

    db.counter.ticket = (db.counter.ticket || 0) + 1;
    const now = new Date();
    const ticket = `HD-${now.getFullYear()}-${String(db.counter.ticket).padStart(4, '0')}`;

    const item = {
      id: crypto.randomUUID(),
      ticket,
      nama,
      nik,
      telepon,
      email,
      alamat,
      jenis,
      pesan,
      status: 'baru',
      note: '',
      file: dokumen?.legacy ? dokumen.file : null,
      fileRef: dokumen && !dokumen.legacy ? storedHelpdeskFile(dokumen) : null,
      fileOriginal: dokumen?.original || null,
      fileSize: dokumen?.bytes || null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString()
    };

    db.helpdesk.unshift(item);
    try {
      await saveDb(db);
    } catch (error) {
      if (dokumen && dokumen.publicId) {
        await deleteCloudinaryAsset({
          publicId: dokumen.publicId,
          resourceType: dokumen.resourceType,
          type: dokumen.type
        });
      }
      throw error;
    }

    return sendJson(res, 201, {
      ok: true,
      ticket,
      message: 'Permohonan berhasil dikirim. Simpan nomor tiket untuk memantau status.'
    });
  }

  /* ---------------------- Autentikasi ---------------------- */

  if (pathname === '/api/login' && method === 'POST') {
    const ip = getClientIp(req);
    if (loginBlocked(ip)) {
      throw httpError(429, 'Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.');
    }
    const body = await readJson(req);
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const staff = db.staff.find((s) => s.username.toLowerCase() === username);

    if (!staff || !verifyPassword(password, staff.password)) {
      noteLoginFailure(ip);
      throw httpError(401, 'Nama pengguna atau kata sandi salah.');
    }

    loginAttempts.delete(ip);
    const token = createSession(staff.username, getSecret(), SESSION_TTL);
    res.setHeader('Set-Cookie', sessionCookie(req, encodeURIComponent(token), Math.floor(SESSION_TTL / 1000)));
    return sendJson(res, 200, {
      ok: true,
      staff: { username: staff.username, name: staff.name, role: staff.role }
    });
  }

  if (pathname === '/api/logout' && method === 'POST') {
    res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/me' && method === 'GET') {
    const staff = getStaff(req, db);
    if (!staff) throw httpError(401, 'Belum masuk.');
    return sendJson(res, 200, { staff });
  }

  /* ---------------------- Admin ---------------------- */

  if (!pathname.startsWith('/api/admin/')) return null;

  const staff = requireStaff(req, db);

  if (pathname === '/api/admin/bootstrap' && method === 'GET') {
    const summary = {
      baru: db.helpdesk.filter((h) => h.status === 'baru').length,
      diproses: db.helpdesk.filter((h) => h.status === 'diproses').length,
      selesai: db.helpdesk.filter((h) => h.status === 'selesai').length,
      ditolak: db.helpdesk.filter((h) => h.status === 'ditolak').length,
      totalHelpdesk: db.helpdesk.length,
      totalNews: db.news.length,
      hariIni: db.helpdesk.filter((h) => {
        const d = new Date(h.createdAt);
        const today = new Date();
        return d.toDateString() === today.toDateString();
      }).length
    };
    return sendJson(res, 200, {
      staff,
      village: db.village,
      stats: db.stats,
      news: sortedNews(db),
      helpdesk: sortedHelpdesk(db),
      summary,
      meta: { updatedAt: db.meta.updatedAt }
    });
  }

  if (pathname === '/api/admin/helpdesk.csv' && method === 'GET') {
    const rows = [
      ['Tiket', 'Nama', 'NIK', 'Telepon', 'Alamat', 'Jenis', 'Status', 'Catatan', 'Diajukan']
    ];
    for (const h of sortedHelpdesk(db)) {
      rows.push([h.ticket, h.nama, h.nik, h.telepon, h.alamat, h.jenis, h.status, h.note || '', h.createdAt]);
    }
    const csv = '\uFEFF' + rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\r\n');
    res.writeHead(200, baseHeaders({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="permohonan-helpdesk.csv"',
      'Cache-Control': 'no-store'
    }));
    return res.end(csv);
  }

  const helpdeskMatch = /^\/api\/admin\/helpdesk\/([^/]+)$/.exec(pathname);
  if (helpdeskMatch && method === 'PATCH') {
    const item = db.helpdesk.find((h) => h.id === helpdeskMatch[1]);
    if (!item) throw httpError(404, 'Permohonan tidak ditemukan.');
    const body = await readJson(req);
    const status = String(body.status || '');
    if (!['baru', 'diproses', 'selesai', 'ditolak'].includes(status)) {
      throw httpError(400, 'Status tidak valid.');
    }

    const hasilFile = body.hasilFile ? await verifiedCloudFile(body.hasilFile, 'hasil') : null;
    if (hasilFile) {
      if (item.hasilRef && item.hasilRef.publicId !== hasilFile.publicId) {
        await deleteCloudinaryAsset({
          publicId: item.hasilRef.publicId,
          resourceType: item.hasilRef.resourceType,
          type: item.hasilRef.type || 'authenticated'
        });
      }
      item.hasilRef = storedHelpdeskFile(hasilFile);
      item.hasilOriginal = hasilFile.original;
      item.notifiedAt = null;
      item.waNotifiedAt = null;
    }

    item.status = status;
    item.note = str(body.note, 500, 'Catatan', { required: false });
    item.updatedAt = new Date().toISOString();
    await saveDb(db);

    let emailResult = { ok: false, skipped: true };
    let waResult = { ok: false, skipped: true };
    if (status === 'selesai' && item.hasilRef) {
      const link = PUBLIC_URL
        ? `${PUBLIC_URL}/api/helpdesk/hasil?token=${encodeURIComponent(fileToken(item))}`
        : '';
      if (item.email && !item.notifiedAt) {
        if (!mailConfigured()) {
          emailResult = { ok: false, skipped: true, error: 'Layanan email belum dikonfigurasi.' };
        } else {
          emailResult = await sendMail(
            completionMail({
              to: item.email,
              nama: item.nama,
              ticket: item.ticket,
              jenis: item.jenis,
              link,
              note: item.note,
              villageName: db.village.nama,
              publicUrl: PUBLIC_URL
            })
          );
          if (emailResult.ok) {
            item.notifiedAt = new Date().toISOString();
            await saveDb(db);
          }
        }
      }

      if (item.telepon && !item.waNotifiedAt) {
        if (!waConfigured()) {
          waResult = { ok: false, skipped: true, error: 'Layanan WhatsApp belum dikonfigurasi.' };
        } else {
          waResult = await sendWaText({
            to: item.telepon,
            message: completionMessage({
              nama: item.nama,
              ticket: item.ticket,
              jenis: item.jenis,
              link,
              note: item.note,
              villageName: db.village.nama,
              publicUrl: PUBLIC_URL
            })
          });
          if (waResult.ok) {
            item.waNotifiedAt = new Date().toISOString();
            await saveDb(db);
          }
        }
      }
    }

    return sendJson(res, 200, {
      ok: true,
      item,
      updatedBy: staff.name,
      email: emailResult,
      whatsapp: waResult
    });
  }

  if (pathname === '/api/admin/news' && method === 'POST') {
    const payload = await readNewsRequest(req);
    const item = await buildNews(payload, null);
    db.news.unshift(item);
    await saveDb(db);
    return sendJson(res, 201, { ok: true, item });
  }

  const newsMatch = /^\/api\/admin\/news\/([^/]+)$/.exec(pathname);
  if (newsMatch && method === 'PUT') {
    const item = db.news.find((n) => n.id === newsMatch[1]);
    if (!item) throw httpError(404, 'Berita tidak ditemukan.');
    const payload = await readNewsRequest(req);
    const updated = await buildNews(payload, item);
    Object.assign(item, updated);
    await saveDb(db);
    return sendJson(res, 200, { ok: true, item });
  }

  if (newsMatch && method === 'DELETE') {
    const index = db.news.findIndex((n) => n.id === newsMatch[1]);
    if (index === -1) throw httpError(404, 'Berita tidak ditemukan.');
    const [removed] = db.news.splice(index, 1);
    await deleteNewsImage(removed);
    await saveDb(db);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/admin/stats' && method === 'PUT') {
    const body = await readJson(req);
    db.stats = normalizeStats(body, db.stats);
    await saveDb(db);
    return sendJson(res, 200, { ok: true, stats: db.stats });
  }

  if (pathname === '/api/admin/village' && method === 'PUT') {
    const body = await readJson(req);
    db.village = normalizeVillage(body, db.village);
    await saveDb(db);
    return sendJson(res, 200, { ok: true, village: db.village });
  }

  const helpdeskFileMatch = /^\/api\/admin\/helpdesk\/([^/]+)\/file$/.exec(pathname);
  if (helpdeskFileMatch && method === 'GET') {
    const item = db.helpdesk.find((h) => h.id === helpdeskFileMatch[1]);
    if (!item) throw httpError(404, 'Permohonan tidak ditemukan.');
    if (!item.fileRef && !item.file) throw httpError(404, 'Tidak ada dokumen yang dilampirkan.');

    if (item.fileRef) {
      const location = privateDownloadUrl({
        publicId: item.fileRef.publicId,
        format: item.fileRef.format,
        resourceType: item.fileRef.resourceType,
        type: item.fileRef.type || 'authenticated',
        attachment: true
      });
      res.writeHead(302, baseHeaders({ Location: location, 'Cache-Control': 'no-store' }));
      return res.end();
    }

    const name = path.basename(item.file);
    if (!isSafeUploadName(name)) throw httpError(400, 'Nama berkas tidak valid.');
    return serveFile(res, path.join(HELPDESK_UPLOAD_DIR, name), { downloadName: name });
  }

  const hasilMatch = /^\/api\/admin\/helpdesk\/([^/]+)\/hasil$/.exec(pathname);
  if (hasilMatch && method === 'GET') {
    const item = db.helpdesk.find((h) => h.id === hasilMatch[1]);
    if (!item) throw httpError(404, 'Permohonan tidak ditemukan.');
    if (!item.hasilRef) throw httpError(404, 'Belum ada dokumen hasil.');
    const location = privateDownloadUrl({
      publicId: item.hasilRef.publicId,
      format: item.hasilRef.format,
      resourceType: item.hasilRef.resourceType,
      type: item.hasilRef.type || 'authenticated',
      attachment: true
    });
    res.writeHead(302, baseHeaders({ Location: location, 'Cache-Control': 'no-store' }));
    return res.end();
  }

  const fileMatch = /^\/api\/admin\/files\/([^/]+)$/.exec(pathname);
  if (fileMatch && method === 'GET') {
    const name = path.basename(fileMatch[1]);
    if (!isSafeUploadName(name)) throw httpError(400, 'Nama berkas tidak valid.');
    return serveFile(res, path.join(HELPDESK_UPLOAD_DIR, name), {
      downloadName: name
    });
  }

  throw httpError(404, 'Endpoint tidak ditemukan.');
}

/* ------------------------------------------------------------------ */
/* Normalisasi data admin                                              */
/* ------------------------------------------------------------------ */

async function readNewsRequest(req) {
  const contentType = String(req.headers['content-type'] || '');

  if (contentType.includes('application/json')) {
    const body = await readJson(req);
    return {
      fields: {
        title: body.title,
        category: body.category,
        date: body.date,
        excerpt: body.excerpt,
        body: body.body,
        pinned: body.pinned === true || body.pinned === 'true',
        hapusGambar: body.hapusGambar === true || body.hapusGambar === 'true'
      },
      cloudImage: await verifiedCloudFile(body.image, 'news')
    };
  }

  if (REMOTE) {
    throw httpError(400, 'Unggahan gambar harus melalui Cloudinary.');
  }

  const parts = await readMultipart(req, MAX_UPLOAD_BODY);
  return {
    fields: {
      title: field(parts, 'title'),
      category: field(parts, 'category'),
      date: field(parts, 'date'),
      excerpt: field(parts, 'excerpt'),
      body: field(parts, 'body'),
      pinned: field(parts, 'pinned') === 'true',
      hapusGambar: field(parts, 'hapusGambar') === 'true'
    },
    upload: filePart(parts, 'image')
  };
}

async function buildNews(payload, existing) {
  const fields = payload.fields || {};
  const title = str(fields.title, 120, 'Judul', { min: 5 });
  const category = str(fields.category, 30, 'Kategori');
  const date = String(fields.date || '').trim();
  const excerpt = str(fields.excerpt, 320, 'Ringkasan', { min: 10 });
  const body = str(fields.body, 6000, 'Isi berita', { min: 20 });
  const pinned = Boolean(fields.pinned);
  const hapusGambar = Boolean(fields.hapusGambar);

  if (!KATEGORI_NEWS.has(category)) throw httpError(400, 'Kategori tidak valid.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw httpError(400, 'Tanggal tidak valid.');

  let image = existing ? existing.image || null : null;
  let imagePublicId = existing ? existing.imagePublicId || null : null;
  let imageResourceType = existing ? existing.imageResourceType || null : null;
  let imageType = existing ? existing.imageType || null : null;
  let imageFormat = existing ? existing.imageFormat || null : null;

  if (payload.cloudImage) {
    await deleteNewsImage(existing);
    image = payload.cloudImage.secureUrl;
    imagePublicId = payload.cloudImage.publicId;
    imageResourceType = payload.cloudImage.resourceType;
    imageType = payload.cloudImage.type;
    imageFormat = payload.cloudImage.format;
  } else if (payload.upload) {
    await deleteNewsImage(existing);
    const saved = saveUpload(payload.upload, NEWS_UPLOAD_DIR, { allowPdf: false });
    image = `/uploads/news/${saved.file}`;
    imagePublicId = null;
    imageResourceType = null;
    imageType = null;
    imageFormat = null;
  } else if (hapusGambar) {
    await deleteNewsImage(existing);
    image = null;
    imagePublicId = null;
    imageResourceType = null;
    imageType = null;
    imageFormat = null;
  }

  return {
    id: existing ? existing.id : crypto.randomUUID(),
    title,
    category,
    date,
    excerpt,
    body,
    image,
    imagePublicId,
    imageResourceType,
    imageType,
    imageFormat,
    pinned
  };
}

function toNumber(value, { max = 100000000, decimal = false } = {}) {
  // Menerima angka polos ("4872"), format Indonesia ("4.872" / "512,4"),
  // maupun format Inggris ("4,872" / "512.4").
  let text = String(value ?? '').trim().replace(/\s|%|ha\b/gi, '').replace(/-/g, '');
  if (!text) return 0;

  if (text.includes(',')) {
    // Koma dipakai sebagai pemisah desimal; titik dibuang sebagai pemisah ribuan.
    text = text.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(text)) {
    // Hanya titik dengan kelompok tiga digit: pemisah ribuan gaya Indonesia.
    text = text.replace(/\./g, '');
  }

  const number = Number(text);
  if (!Number.isFinite(number) || number < 0) return 0;
  const clamped = Math.min(number, max);
  return decimal ? Math.round(clamped * 10) / 10 : Math.round(clamped);
}

function normalizeList(list, maxItems = 12) {
  if (!Array.isArray(list)) return [];
  return list
    .slice(0, maxItems)
    .map((item) => ({
      label: String(item?.label ?? '').trim().slice(0, 40),
      value: toNumber(item?.value)
    }))
    .filter((item) => item.label);
}

function normalizeStats(input, previous) {
  const base = previous || {};
  const pick = (key, opts) =>
    input[key] === undefined ? toNumber(base[key], opts) : toNumber(input[key], opts);

  return {
    penduduk: pick('penduduk'),
    lakiLaki: pick('lakiLaki'),
    perempuan: pick('perempuan'),
    kk: pick('kk'),
    rt: pick('rt', { max: 1000 }),
    rw: pick('rw', { max: 1000 }),
    luas: pick('luas', { max: 1000000, decimal: true }),
    usia: input.usia === undefined ? base.usia || [] : normalizeList(input.usia, 20),
    pendidikan: input.pendidikan === undefined ? base.pendidikan || [] : normalizeList(input.pendidikan, 20),
    pekerjaan: input.pekerjaan === undefined ? base.pekerjaan || [] : normalizeList(input.pekerjaan, 20),
    dusun: Array.isArray(input.dusun)
      ? input.dusun.slice(0, 20).map((d) => ({
          nama: String(d?.nama ?? '').trim().slice(0, 60),
          penduduk: toNumber(d?.penduduk),
          kk: toNumber(d?.kk)
        })).filter((d) => d.nama)
      : base.dusun || []
  };
}

function normalizeVillage(input, previous) {
  const base = previous || {};
  const text = (key, max) =>
    input[key] === undefined ? String(base[key] ?? '') : String(input[key] ?? '').trim().slice(0, max);

  const misi = Array.isArray(input.misi)
    ? input.misi.map((m) => String(m ?? '').trim().slice(0, 300)).filter(Boolean).slice(0, 8)
    : base.misi || [];

  const batas = {
    utara: input.batas?.utara === undefined ? base.batas?.utara || '' : String(input.batas.utara).trim().slice(0, 120),
    selatan: input.batas?.selatan === undefined ? base.batas?.selatan || '' : String(input.batas.selatan).trim().slice(0, 120),
    timur: input.batas?.timur === undefined ? base.batas?.timur || '' : String(input.batas.timur).trim().slice(0, 120),
    barat: input.batas?.barat === undefined ? base.batas?.barat || '' : String(input.batas.barat).trim().slice(0, 120)
  };

  const mapUrl = (value, fallback) => {
    const raw = value === undefined ? fallback : value;
    const text = String(raw ?? '').trim().slice(0, 500);
    return /^https?:\/\//i.test(text) ? text : '';
  };

  const peta = {
    kantor: {
      link: mapUrl(input.peta?.kantor?.link, base.peta?.kantor?.link),
      embed: mapUrl(input.peta?.kantor?.embed, base.peta?.kantor?.embed)
    },
    wilayah: {
      link: mapUrl(input.peta?.wilayah?.link, base.peta?.wilayah?.link),
      embed: mapUrl(input.peta?.wilayah?.embed, base.peta?.wilayah?.embed)
    }
  };

  const required = [
    ['nama', 80],
    ['kecamatan', 60],
    ['kabupaten', 60],
    ['provinsi', 60]
  ];
  for (const [key, max] of required) {
    if (input[key] !== undefined && !String(input[key]).trim()) {
      throw httpError(400, `Kolom ${key} wajib diisi.`);
    }
  }

  const perangkat = Array.isArray(input.perangkat)
    ? input.perangkat
        .slice(0, 40)
        .map((p) => ({
          nama: String(p?.nama ?? '').trim().slice(0, 100),
          jabatan: String(p?.jabatan ?? '').trim().slice(0, 100),
          tingkat: Math.min(Math.max(parseInt(p?.tingkat, 10) || 1, 1), 6),
          foto: mapUrl(p?.foto, '')
        }))
        .filter((p) => p.nama || p.jabatan)
    : base.perangkat || [];

  return {
    ...base,
    nama: text('nama', 80),
    kecamatan: text('kecamatan', 60),
    kabupaten: text('kabupaten', 60),
    provinsi: text('provinsi', 60),
    kodePos: text('kodePos', 10),
    alamat: text('alamat', 200),
    telepon: text('telepon', 40),
    whatsapp: text('whatsapp', 40),
    email: text('email', 120),
    tiktok: text('tiktok', 60),
    jamLayanan: text('jamLayanan', 120),
    kepalaDesa: text('kepalaDesa', 100),
    fotoKades: mapUrl(input.fotoKades, base.fotoKades),
    fotoHero: mapUrl(input.fotoHero, base.fotoHero),
    fotoSekilas: mapUrl(input.fotoSekilas, base.fotoSekilas),
    fotoSambutan: mapUrl(input.fotoSambutan, base.fotoSambutan),
    periode: text('periode', 40),
    perangkat,
    tagline: text('tagline', 160),
    sambutan: text('sambutan', 2500),
    pengantar: text('pengantar', 1500),
    visi: text('visi', 1200),
    sejarah: text('sejarah', 8000),
    ketinggian: text('ketinggian', 60),
    jarakKecamatan: text('jarakKecamatan', 40),
    misi,
    batas,
    peta
  };
}

/* ------------------------------------------------------------------ */
/* Routing halaman & aset                                              */
/* ------------------------------------------------------------------ */

const SPA_ROUTES = new Set(['/', '/profil', '/warga', '/helpdesk']);

async function servePage(res, file, cache = 'no-cache') {
  const absolute = pageFile(file);
  const html = await fs.promises.readFile(absolute, 'utf8');
  res.writeHead(200, baseHeaders({
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
    'Cache-Control': cache
  }));
  res.end(html);
}

async function handleRequest(req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname);
  } catch {
    return sendText(res, 400, 'Alamat tidak valid.');
  }
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  if (isSecureRequest(req)) {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000');
  }

  if (pathname.startsWith('/api/')) {
    const db = await loadDb();
    const handled = await handleApi(req, res, pathname, url, db);
    if (handled === null) throw httpError(404, 'Endpoint tidak ditemukan.');
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendText(res, 405, 'Metode tidak diizinkan.');
  }

  if (pathname === '/login') return servePage(res, 'login.html');
  if (pathname === '/admin') return servePage(res, 'admin.html');
  if (SPA_ROUTES.has(pathname)) return servePage(res, 'index.html');
  if (pathname === '/favicon.ico') return serveFile(res, pageFile('assets/img/favicon.svg'));

  if (pathname.startsWith('/assets/')) {
    const target = path.normalize(path.join(PUBLIC_DIR, pathname));
    if (!target.startsWith(PUBLIC_DIR + path.sep)) return sendText(res, 403, 'Akses ditolak.');
    return serveFile(res, target, { cache: 'no-cache' });
  }

  if (pathname.startsWith('/uploads/news/')) {
    const name = path.basename(pathname);
    if (!isSafeUploadName(name)) return sendText(res, 404, 'Berkas tidak ditemukan.');
    return serveFile(res, path.join(NEWS_UPLOAD_DIR, name), { cache: 'public, max-age=86400' });
  }

  // Rute tanpa ekstensi diarahkan ke SPA (menampilkan halaman 404 yang ramah).
  if (!path.extname(pathname)) return servePage(res, 'index.html');

  return sendText(res, 404, 'Halaman tidak ditemukan.');
}

function handler(req, res) {
  handleRequest(req, res).catch((err) => {
    const status = err.status || 500;
    if (status >= 500) console.error('[server]', err);
    if (res.headersSent) {
      res.destroy();
      return;
    }
    if (req.url && req.url.startsWith('/api/')) {
      sendJson(res, status, {
        error: err.expose ? err.message : 'Terjadi kesalahan pada server. Silakan coba lagi.'
      });
    } else {
      sendText(res, status, err.expose ? err.message : 'Terjadi kesalahan pada server.');
    }
  });
}

if (require.main === module) {
  const server = http.createServer(handler);

  server.listen(PORT, HOST, () => {
    const localUrl = `http://${HOST}:${PORT}`;
    const shownUrl = PUBLIC_URL || localUrl;
    console.log('');
    console.log('  Website Desa Samudra Jaya siap dibuka.');
    console.log(`  ➜  ${shownUrl}`);
    console.log(`  ➜  Panel staff: ${shownUrl}/admin`);
    if (HOST === '0.0.0.0' && !PUBLIC_URL) {
      console.log(`  ➜  Jaringan lokal: http://<IP-komputer-ini>:${PORT}`);
    }
    if (!PUBLIC_URL.startsWith('https://')) {
      console.log('  ⚠  Akses belum HTTPS. Gunakan Caddy/Cloudflare Tunnel sebelum dipakai publik.');
    }
    console.log('');
  });

  process.on('SIGINT', () => {
    server.close(() => process.exit(0));
  });
}

module.exports = { handler, handleRequest };
