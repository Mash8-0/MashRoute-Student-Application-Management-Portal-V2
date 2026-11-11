const path = require('node:path');
const fs = require('node:fs/promises');
const { getDriveClient } = require('../config/drive');
const { uploadsRoot, legacyRoot } = require('../config/storage');
const MAX_BYTES = 25 * 1024 * 1024;
function driveId(value) {
  try {
    const url = new URL(value);
    if (!['drive.google.com', 'www.googleapis.com'].includes(url.hostname)) return null;
    return url.searchParams.get('id') || url.pathname.match(/\/d\/([\w-]+)/)?.[1] || null;
  } catch { return null; }
}
async function limitedStream(stream) {
  const chunks = []; let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_BYTES) { stream.destroy?.(); throw { statusCode: 413, message: 'Stored file exceeds the download limit' }; }
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}
async function localBytes(candidate) {
  const real = await fs.realpath(candidate);
  const roots = await Promise.all([uploadsRoot, legacyRoot].map(root => fs.realpath(root).catch(() => null)));
  if (!roots.some(root => root && real.startsWith(root + path.sep))) throw { statusCode: 403, message: 'Invalid storage path' };
  if ((await fs.stat(real)).size > MAX_BYTES) throw { statusCode: 413, message: 'Stored file exceeds the download limit' };
  return fs.readFile(real);
}
async function driveBytes(id) {
  const response = await getDriveClient().files.get({ fileId: id, alt: 'media', supportsAllDrives: true }, { responseType: 'stream', timeout: 15000 });
  return limitedStream(response.data);
}
async function readStoredFile(row) {
  const db = require('../config/database');
  let asset = row.fileUrl ? await db.storageAsset.findUnique({ where: { originalUrl: row.fileUrl } }) : null;
  if (!asset && row.fileUrl) {
    const { localRelative, allowedOrigins } = require('./localStoragePath');
    const relative = localRelative(row.fileUrl);
    if (relative) {
      const canonical = `/uploads/${relative}`;
      const aliases = [...new Set([canonical, canonical.slice(1), ...allowedOrigins().flatMap(origin => [origin + canonical, origin + encodeURI(canonical)])])];
      const matches = await db.storageAsset.findMany({ where: { originalUrl: { in: aliases } } });
      if (matches.length > 1) throw { statusCode: 409, message: 'Stored file aliases require operator review' };
      asset = matches[0];
    }
  }
  if (asset) {
    if (row.tenantId && asset.tenantId && row.tenantId !== asset.tenantId) throw { statusCode: 404, message: 'File unavailable' };
    if (asset.provider === 'DRIVE' && asset.syncStatus === 'SYNCED') {
      try { return await driveBytes(asset.driveFileId); }
      catch (error) { try { return await localBytes(asset.localPath); } catch { throw error; } }
    }
    return localBytes(asset.localPath);
  }
  // Cloudinary publicId is not a Drive file ID. Identify the provider from trusted metadata/URL.
  const id = driveId(row.fileUrl) || (row.fileSource === 'google_drive' ? row.publicId : null);
  if (id) return driveBytes(id);
  const value = String(row.fileUrl || '');
  let pathname = value;
  if (/^https?:/.test(value)) {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname === 'res.cloudinary.com' && process.env.CLOUDINARY_CLOUD_NAME && url.pathname.startsWith(`/${process.env.CLOUDINARY_CLOUD_NAME}/`)) {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
      if (!response.ok || !response.body) throw { statusCode: 422, message: 'Legacy Cloudinary file requires operator recovery' };
      return limitedStream(response.body);
    }
    const allowed = [process.env.PUBLIC_API_URL, process.env.BACKEND_URL, 'http://localhost:3001'].filter(Boolean).map(value => new URL(value).origin);
    if (!allowed.includes(url.origin)) throw { statusCode: 422, message: 'Legacy storage requires controlled migration' };
    pathname = url.pathname;
  }
  if (!pathname.startsWith('/uploads/')) throw { statusCode: 404, message: 'File unavailable' };
  const relative = decodeURIComponent(pathname.slice('/uploads/'.length));
  for (const root of [...new Set([uploadsRoot, legacyRoot])]) {
    const candidate = path.resolve(root, relative);
    if (!candidate.startsWith(root + path.sep)) throw { statusCode: 403, message: 'Invalid storage path' };
    try { return await localBytes(candidate); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  throw { statusCode: 404, message: 'File unavailable' };
}
module.exports = { readStoredFile, driveId, limitedStream, localBytes };
