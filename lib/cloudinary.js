'use strict';

require('./env');

const crypto = require('node:crypto');

const CLOUD_NAME = String(process.env.CLOUDINARY_CLOUD_NAME || '').trim();
const API_KEY = String(process.env.CLOUDINARY_API_KEY || '').trim();
const API_SECRET = String(process.env.CLOUDINARY_API_SECRET || '').trim();
const BASE_FOLDER = String(process.env.CLOUDINARY_FOLDER || 'desa-samudra-jaya')
  .trim()
  .replace(/^\/+|\/+$/g, '');

function isConfigured() {
  return Boolean(CLOUD_NAME && API_KEY && API_SECRET);
}

function assertConfigured() {
  if (!isConfigured()) {
    throw new Error(
      'Cloudinary belum dikonfigurasi. Isi CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, dan CLOUDINARY_API_SECRET.'
    );
  }
}

function publicConfig() {
  return isConfigured() ? { cloudName: CLOUD_NAME, apiKey: API_KEY } : null;
}

const PURPOSE_FOLDER = { helpdesk: 'helpdesk', hasil: 'helpdesk-hasil', news: 'news' };

function uploadPurpose(purpose) {
  const key = Object.prototype.hasOwnProperty.call(PURPOSE_FOLDER, purpose) ? purpose : 'news';
  return {
    type: key === 'news' ? 'upload' : 'authenticated',
    folder: `${BASE_FOLDER}/${PURPOSE_FOLDER[key]}`
  };
}

function signParams(params) {
  assertConfigured();
  const toSign = Object.keys(params)
    .filter((key) => params[key] !== undefined && params[key] !== null && params[key] !== '')
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return crypto.createHash('sha1').update(toSign + API_SECRET).digest('hex');
}

/**
 * Parameter untuk upload langsung dari browser ke Cloudinary.
 * Rahasia API tidak pernah dikirim ke browser; hanya tanda tangan untuk
 * satu kali unggah dengan folder dan tipe yang sudah ditentukan server.
 */
function createUploadSignature({ purpose, contentType }) {
  assertConfigured();

  // PDF dan gambar sama-sama memakai resource_type "image" di Cloudinary.
  // Dengan begitu public_id tidak menyertakan ekstensi dan unduhan privat
  // (private_download_url) bekerja konsisten untuk JPG/PNG/WEBP maupun PDF.
  const resourceType = 'image';
  const { type, folder } = uploadPurpose(purpose);
  const timestamp = Math.floor(Date.now() / 1000);

  const params = {
    folder,
    timestamp,
    type
  };
  const signature = signParams(params);

  return {
    cloudName: CLOUD_NAME,
    apiKey: API_KEY,
    resourceType,
    ...params,
    signature
  };
}

function adminAuthHeader() {
  assertConfigured();
  return `Basic ${Buffer.from(`${API_KEY}:${API_SECRET}`).toString('base64')}`;
}

async function getAsset({ publicId, resourceType, type }) {
  assertConfigured();
  const safeId = String(publicId || '')
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  const url = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/resources/${encodeURIComponent(
    resourceType
  )}/${encodeURIComponent(type)}/${safeId}`;

  const response = await fetch(url, { headers: { Authorization: adminAuthHeader() } });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error?.message || `Cloudinary menolak permintaan (${response.status}).`;
    throw new Error(message);
  }
  return payload;
}

/**
 * Memastikan berkas yang dikirim benar-benar ada di Cloudinary, berada di
 * folder yang benar, bertipe private/authenticated, dan tidak melebihi batas.
 */
async function verifyUploadedAsset({
  publicId,
  resourceType,
  type,
  purpose,
  maxBytes = 5 * 1024 * 1024
}) {
  const { type: expectedType, folder: expectedFolder } = uploadPurpose(purpose);

  if (!publicId) throw new Error('Berkas Cloudinary tidak lengkap.');
  if (type !== expectedType) throw new Error('Tipe berkas tidak sesuai.');
  if (!['image', 'raw'].includes(resourceType)) throw new Error('Jenis berkas tidak didukung.');

  const asset = await getAsset({ publicId, resourceType, type: expectedType });

  if (asset.type !== expectedType) throw new Error('Berkas tidak tersimpan sebagai berkas privat.');
  if (asset.resource_type !== resourceType) throw new Error('Jenis berkas tidak sesuai.');
  const assetFolder = String(asset.folder || asset.asset_folder || '');
  const publicIdInFolder = String(asset.public_id || '').startsWith(`${expectedFolder}/`);
  if (!assetFolder.startsWith(expectedFolder) && !publicIdInFolder) {
    throw new Error('Berkas berada di folder yang tidak diizinkan.');
  }
  if (Number(asset.bytes) > maxBytes) throw new Error('Ukuran berkas melebihi 5 MB.');

  // PDF diunggah sebagai resource_type "image" agar public_id-nya bersih dan
  // private_download_url dapat dipakai untuk semua jenis dokumen.
  const formats =
    resourceType === 'raw' ? ['pdf'] : ['jpg', 'jpeg', 'png', 'webp', 'pdf'];
  if (!formats.includes(String(asset.format || '').toLowerCase())) {
    throw new Error('Format berkas harus JPG, PNG, WEBP, atau PDF.');
  }

  return {
    publicId: asset.public_id,
    resourceType: asset.resource_type,
    type: asset.type,
    format: asset.format,
    bytes: Number(asset.bytes) || 0,
    original: String(asset.original_filename || 'dokumen').slice(0, 120),
    folder: asset.folder || expectedFolder,
    secureUrl: asset.secure_url || null
  };
}

/** URL unduhan sementara (default 1 jam) untuk dokumen helpdesk privat. */
function privateDownloadUrl({
  publicId,
  format,
  resourceType = 'image',
  type = 'authenticated',
  expiresAt = Math.floor(Date.now() / 1000) + 60 * 60,
  attachment = false
}) {
  assertConfigured();
  const params = {
    public_id: publicId,
    format,
    timestamp: Math.floor(Date.now() / 1000),
    type,
    expires_at: expiresAt
  };
  if (attachment) params.attachment = 'true';

  const signature = signParams(params);
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  }
  query.set('signature', signature);
  query.set('api_key', API_KEY);
  const resource = resourceType === 'raw' ? 'raw' : 'image';
  return `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${resource}/download?${query.toString()}`;
}

async function deleteAsset({ publicId, resourceType = 'image', type = 'upload' }) {
  if (!isConfigured() || !publicId) return;
  const url = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/resources/${encodeURIComponent(
    resourceType
  )}/${encodeURIComponent(type)}?public_id=${encodeURIComponent(publicId)}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: adminAuthHeader() }
  });
  if (!response.ok && response.status !== 404) {
    const payload = await response.json().catch(() => null);
    console.error('[cloudinary] gagal menghapus', publicId, payload?.error?.message || response.status);
  }
}

module.exports = {
  BASE_FOLDER,
  isConfigured,
  publicConfig,
  createUploadSignature,
  verifyUploadedAsset,
  privateDownloadUrl,
  deleteAsset
};
