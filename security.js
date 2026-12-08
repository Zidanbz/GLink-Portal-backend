const { createHash, timingSafeEqual } = require('crypto');
function sameSecret(actual, expected) {
  return typeof actual === 'string' && timingSafeEqual(
    createHash('sha256').update(actual).digest(), createHash('sha256').update(expected).digest(),
  );
}
function backendAccess(req, res, next) {
  const secret = process.env.BACKEND_API_SECRET;
  // Never publish the existing unauthenticated API merely by selecting Firebase.
  if ((process.env.VERCEL || process.env.DATA_PROVIDER === 'firebase') && (!secret || secret.length < 32)) {
    return res.status(503).json({ success: false, message: 'BACKEND_API_SECRET minimal 32 karakter wajib dikonfigurasi.' });
  }
  if (secret && !sameSecret(req.get('x-glink-secret'), secret)) {
    return res.status(401).json({ success: false, message: 'Akses tidak diizinkan.' });
  }
  next();
}
module.exports = { backendAccess, sameSecret };

function adminAccess(req, res, next) {
  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password || password.length < 8) return res.status(503).json({ success: false, message: 'Akun admin belum dikonfigurasi pada backend.' });
  const authorization = req.get('authorization') || '';
  let credentials = '';
  if (/^Basic [A-Za-z0-9+/=]+$/i.test(authorization) && authorization.length < 4096) credentials = Buffer.from(authorization.slice(6), 'base64').toString('utf8');
  const separator = credentials.indexOf(':');
  const userMatches = sameSecret(credentials.slice(0, separator), username);
  const passwordMatches = sameSecret(credentials.slice(separator + 1), password);
  if (separator < 0 || !userMatches || !passwordMatches) return res.status(401).json({ success: false, message: 'Akses admin tidak diizinkan.' });
  next();
}
module.exports.adminAccess = adminAccess;
