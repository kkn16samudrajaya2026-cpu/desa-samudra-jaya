'use strict';

require('./env');

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { hashPassword } = require('./auth');
const { createSeed } = require('./seed');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const PUBLIC_DIR = path.join(ROOT, 'public');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const NEWS_UPLOAD_DIR = path.join(UPLOAD_DIR, 'news');
const HELPDESK_UPLOAD_DIR = path.join(UPLOAD_DIR, 'helpdesk');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const SECRET_PATH = path.join(DATA_DIR, '.secret');

const SUPABASE_URL = String(process.env.SUPABASE_URL || '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/rest\/v1$/i, '');
const SUPABASE_KEY = String(
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || ''
).trim();
const SUPABASE_TABLE = String(process.env.SUPABASE_DATA_TABLE || 'desa_data').trim();
const SUPABASE_ROW = 'main';
const SERVERLESS = Boolean(process.env.VERCEL);
const REMOTE = Boolean(SUPABASE_URL && SUPABASE_KEY);

// Di Vercel (dan hosting serverless lain) filesystem read-only. Jangan membuat
// folder lokal di sana; semua data disimpan di Supabase.
if (!REMOTE && !SERVERLESS) {
  for (const dir of [DATA_DIR, PUBLIC_DIR, UPLOAD_DIR, NEWS_UPLOAD_DIR, HELPDESK_UPLOAD_DIR]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

let localDb = null;

function initialAdminPassword() {
  const supplied = String(process.env.ADMIN_INITIAL_PASSWORD || '');
  if (supplied.trim()) {
    if (supplied.length < 10) {
      throw new Error('ADMIN_INITIAL_PASSWORD minimal 10 karakter.');
    }
    return supplied;
  }
  if (REMOTE) {
    throw new Error(
      'ADMIN_INITIAL_PASSWORD belum diatur. Isi variabel ini di Vercel sebelum membuka website, ' +
        'lalu ganti kata sandi lewat panel staff.'
    );
  }
  return 'desa2026';
}

function newSeed() {
  return createSeed(hashPassword, initialAdminPassword());
}

function attachRev(doc, version) {
  Object.defineProperty(doc, '__rev', {
    value: Number(version) || 0,
    writable: true,
    enumerable: false,
    configurable: true
  });
  return doc;
}

function writeLocalDb() {
  const tmp = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(localDb, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

function loadLocalDb() {
  if (localDb) return localDb;

  if (fs.existsSync(DB_PATH)) {
    try {
      localDb = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
    } catch (err) {
      throw new Error(`Berkas data/db.json rusak: ${err.message}`);
    }
  } else {
    localDb = newSeed();
    writeLocalDb();
  }

  return localDb;
}

async function supabaseRequest(pathname, options = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${pathname}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      ...options.headers
    }
  });

  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = text;
  }

  if (!response.ok) {
    const message = payload?.message || payload?.hint || text || response.statusText;
    const error = new Error(`Supabase (${response.status}): ${message}`);
    error.status = response.status;
    throw error;
  }

  return payload;
}

function selectPath() {
  return `${encodeURIComponent(SUPABASE_TABLE)}?id=eq.${SUPABASE_ROW}&select=doc,version`;
}

async function loadRemoteDb() {
  const rows = await supabaseRequest(selectPath());
  if (Array.isArray(rows) && rows.length) {
    return attachRev(rows[0].doc, rows[0].version);
  }

  const seeded = newSeed();
  attachRev(seeded, 1);
  try {
    const inserted = await supabaseRequest(`${encodeURIComponent(SUPABASE_TABLE)}`, {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ id: SUPABASE_ROW, doc: seeded, version: 1 })
    });
    if (Array.isArray(inserted) && inserted.length) {
      return attachRev(inserted[0].doc, inserted[0].version);
    }
    return seeded;
  } catch (err) {
    // Instance lain mungkin sudah membuat baris yang sama.
    const retry = await supabaseRequest(selectPath());
    if (Array.isArray(retry) && retry.length) {
      return attachRev(retry[0].doc, retry[0].version);
    }
    throw err;
  }
}

async function saveRemoteDb(db) {
  const version = Number(db.__rev) || 0;
  const rows = await supabaseRequest(
    `${encodeURIComponent(SUPABASE_TABLE)}?id=eq.${SUPABASE_ROW}&version=eq.${version}`,
    {
      method: 'PATCH',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        doc: db,
        version: version + 1,
        updated_at: new Date().toISOString()
      })
    }
  );

  if (!Array.isArray(rows) || !rows.length) {
    const error = new Error('Data baru saja diubah pengguna lain. Muat ulang halaman lalu coba lagi.');
    error.status = 409;
    error.expose = true;
    throw error;
  }

  attachRev(db, version + 1);
}

async function loadDb() {
  if (REMOTE) return loadRemoteDb();
  if (SERVERLESS) {
    throw new Error(
      'SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum diatur di Vercel. ' +
        'Tambahkan keduanya di Settings > Environment Variables lalu redeploy.'
    );
  }
  return loadLocalDb();
}

async function saveDb(db) {
  db.meta = db.meta || {};
  db.meta.updatedAt = new Date().toISOString();
  if (REMOTE) return saveRemoteDb(db);
  localDb = db;
  writeLocalDb();
}

function getSecret() {
  const fromEnv = String(process.env.SESSION_SECRET || '').trim();
  if (fromEnv.length >= 32) return fromEnv;

  if (REMOTE) {
    // Kunci layanan Supabase sudah rahasia dan stabil; dipakai sebagai
    // cadangan agar sesi tidak berubah setiap kali fungsi serverless dingin.
    if (SUPABASE_KEY.length >= 32) return SUPABASE_KEY;
    throw new Error('SESSION_SECRET minimal 32 karakter wajib diisi di Vercel.');
  }

  if (SERVERLESS) {
    throw new Error('SESSION_SECRET minimal 32 karakter wajib diisi di Vercel.');
  }

  if (fs.existsSync(SECRET_PATH)) {
    const secret = fs.readFileSync(SECRET_PATH, 'utf8').trim();
    if (secret.length >= 32) return secret;
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, secret, { mode: 0o600 });
  return secret;
}

module.exports = {
  ROOT,
  DATA_DIR,
  PUBLIC_DIR,
  UPLOAD_DIR,
  NEWS_UPLOAD_DIR,
  HELPDESK_UPLOAD_DIR,
  DB_PATH,
  REMOTE,
  loadDb,
  saveDb,
  getSecret,
  initialAdminPassword
};
