'use strict';

/**
 * Titik masuk Vercel untuk semua permintaan /api/*.
 *
 * Vercel pada proyek ini tidak meneruskan path bersarang (mis.
 * /api/admin/bootstrap) ke berkas catch-all `[...all].js`, sehingga
 * vercel.json memakai rewrite:
 *
 *   /api/:path*  ->  /api?all=:path*
 *
 * Berkas ini mengembalikan `/api?all=admin/bootstrap` menjadi
 * `/api/admin/bootstrap` sebelum diteruskan ke server.js.
 */
const { handler } = require('../server');

function restorePath(req) {
  const rawUrl = req.url || '/';
  const [pathPart, queryPart = ''] = rawUrl.split('?');
  if (pathPart !== '/api' && pathPart !== '/api/') return;

  const params = new URLSearchParams(queryPart);
  let rest = params.get('all') ?? '';
  if (!rest && req.query && req.query.all) {
    rest = Array.isArray(req.query.all) ? req.query.all.join('/') : String(req.query.all);
  }

  rest = String(rest).replace(/^\/+/, '');
  if (!rest) return;

  params.delete('all');
  const qs = params.toString();
  req.url = `/api/${rest}${qs ? `?${qs}` : ''}`;
}

module.exports = (req, res) => {
  restorePath(req);
  return handler(req, res);
};
