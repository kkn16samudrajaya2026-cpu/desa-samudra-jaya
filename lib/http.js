'use strict';

const MAX_JSON_BODY = 1024 * 1024; // 1 MB

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}

function httpError(status, message) {
  return new HttpError(status, message);
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendText(res, status, text, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store'
  });
  res.end(text);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(value);
    } catch {
      cookies[key] = value;
    }
  }
  return cookies;
}

async function readRawBody(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw httpError(413, 'Ukuran data melebihi batas yang diizinkan.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJson(req) {
  const contentType = String(req.headers['content-type'] || '');
  if (!contentType.includes('application/json')) {
    throw httpError(415, 'Permintaan harus berformat JSON.');
  }
  const raw = await readRawBody(req, MAX_JSON_BODY);
  if (!raw.length) return {};
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch {
    throw httpError(400, 'Format JSON tidak valid.');
  }
}

/**
 * Parser multipart/form-data sederhana tanpa dependensi.
 * Mengembalikan array { name, filename, contentType, data }.
 */
function parseMultipart(buffer, boundary) {
  const parts = [];
  if (!boundary) return parts;

  const boundaryBuf = Buffer.from(`--${boundary}`);
  let cursor = buffer.indexOf(boundaryBuf);
  if (cursor === -1) return parts;

  let guard = 0;

  while (guard++ < 40) {
    let start = cursor + boundaryBuf.length;
    // Boundary penutup: --boundary--
    if (buffer[start] === 45 && buffer[start + 1] === 45) break;
    if (buffer[start] === 13 && buffer[start + 1] === 10) start += 2;
    else start += 1;

    const next = buffer.indexOf(boundaryBuf, start);
    if (next === -1) break;

    let end = next;
    if (buffer[end - 2] === 13 && buffer[end - 1] === 10) end -= 2;

    const part = buffer.slice(start, end);
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd !== -1) {
      const headers = part.slice(0, headerEnd).toString('utf8');
      const data = part.slice(headerEnd + 4);
      const name = (/name="([^"]*)"/i.exec(headers) || [])[1] || '';
      const filename = (/filename="([^"]*)"/i.exec(headers) || [])[1] || '';
      const type = (/content-type:\s*([^\r\n]+)/i.exec(headers) || [])[1] || '';
      parts.push({ name, filename, contentType: type.trim(), data });
    }

    cursor = next;
  }

  return parts;
}

async function readMultipart(req, limit) {
  const contentType = String(req.headers['content-type'] || '');
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType);
  if (!contentType.includes('multipart/form-data') || !match) {
    throw httpError(415, 'Permintaan harus berformat multipart/form-data.');
  }
  const raw = await readRawBody(req, limit);
  return parseMultipart(raw, (match[1] || match[2]).trim());
}

/** Ambil nilai field teks dari hasil parse multipart. */
function field(parts, name, fallback = '') {
  const part = parts.find((p) => p.name === name && !p.filename);
  if (!part) return fallback;
  return part.data.toString('utf8');
}

function filePart(parts, name) {
  const part = parts.find((p) => p.name === name && p.filename);
  if (!part || !part.data.length) return null;
  return part;
}

module.exports = {
  HttpError,
  httpError,
  sendJson,
  sendText,
  parseCookies,
  readJson,
  readMultipart,
  parseMultipart,
  field,
  filePart
};
