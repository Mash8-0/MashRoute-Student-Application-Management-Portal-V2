const path = require('node:path');
function allowedOrigins() {
  return [...new Set([process.env.PUBLIC_API_URL, process.env.BACKEND_URL,
    'http://localhost:3001', 'http://127.0.0.1:3001'].filter(Boolean).map(value => new URL(value).origin))];
}
function localRelative(value, origins = allowedOrigins()) {
  if (typeof value !== 'string') return null;
  let pathname = value;
  if (/^https?:\/\//.test(value)) {
    const url = new URL(value);
    if (!origins.includes(url.origin)) return null;
    pathname = url.pathname;
  }
  if (!/^\/?uploads\//.test(pathname)) return null;
  const relative = decodeURIComponent(pathname.replace(/^\/?uploads\//, ''));
  if (!relative || relative.includes('\0') || relative.includes('\\') ||
      relative.split('/').includes('..') || path.isAbsolute(relative)) throw Error('UNSAFE_PATH');
  return path.posix.normalize(relative);
}
module.exports = { allowedOrigins, localRelative };
