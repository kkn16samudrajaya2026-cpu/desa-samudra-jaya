'use strict';

/**
 * Titik masuk Vercel untuk semua permintaan /api/*.
 *
 * Nama berkas catch-all (bukan rewrite) dipakai agar path asli tetap sampai
 * ke server.js, sehingga semua endpoint yang sudah ada langsung bekerja.
 */
const { handler } = require('../server');

module.exports = (req, res) => {
  // Beberapa konfigurasi Vercel hanya meneruskan segmen path melalui
  // req.query.all. Lengkapi kembali menjadi URL /api/... bila perlu.
  if (!req.url || !/^\/api(?:[/?]|$)/.test(req.url)) {
    const segments = req.query && req.query.all;
    const path = Array.isArray(segments) ? segments.join('/') : String(segments || '');
    if (path) req.url = `/api/${path}`;
  }
  return handler(req, res);
};
