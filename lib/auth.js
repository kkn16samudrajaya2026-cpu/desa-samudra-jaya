'use strict';

const crypto = require('node:crypto');

const ITERATIONS = 120000;

/** Membuat hash password dengan PBKDF2 + salt acak. */
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .pbkdf2Sync(String(password), salt, ITERATIONS, 32, 'sha256')
    .toString('hex');
  return `pbkdf2$${ITERATIONS}$${salt}$${hash}`;
}

/** Memverifikasi password terhadap hash tersimpan. */
function verifyPassword(password, stored) {
  try {
    const [scheme, iterations, salt, hash] = String(stored).split('$');
    if (scheme !== 'pbkdf2' || !salt || !hash) return false;
    const expected = Buffer.from(hash, 'hex');
    const actual = crypto.pbkdf2Sync(
      String(password),
      salt,
      Number(iterations) || ITERATIONS,
      expected.length,
      'sha256'
    );
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function sign(value, secret) {
  return crypto.createHmac('sha256', secret).update(value).digest('base64url');
}

/** Token sesi stateless: payload base64url + tanda tangan HMAC. */
function createSession(username, secret, ttlMs = 1000 * 60 * 60 * 8) {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: Date.now() + ttlMs })
  ).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

function readSession(token, secret) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;

  const expected = sign(payload, secret);
  const given = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (given.length !== wanted.length || !crypto.timingSafeEqual(given, wanted)) {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.u || !data.exp || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

module.exports = { hashPassword, verifyPassword, createSession, readSession };
