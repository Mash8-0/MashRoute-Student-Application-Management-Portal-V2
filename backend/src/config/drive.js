const { google } = require('googleapis');
const fs = require('node:fs');

function refreshToken() {
  if (process.env.GOOGLE_REFRESH_TOKEN_FILE) {
    const location = process.env.GOOGLE_REFRESH_TOKEN_FILE;
    const stat = fs.lstatSync(location);
    if (!stat.isFile() || stat.isSymbolicLink() || (stat.mode & 0o077)) throw Object.assign(new Error('Drive credential file must be a private regular file (0600)'), { safe: 'CREDENTIAL_FILE_PERMISSIONS' });
    return fs.readFileSync(location, 'utf8').trim();
  }
  return (process.env.GOOGLE_REFRESH_TOKEN || '').trim();
}
function configuration() {
  const real = value => typeof value === 'string' && value.trim().length > 10 && !/^(your_|replace|changeme)/i.test(value.trim());
  let tokenPresent = false;
  try { tokenPresent = real(refreshToken()); } catch { /* Readiness reports missing/unreadable credentials, never their contents. */ }
  return { folder: real(process.env.GOOGLE_DRIVE_FOLDER_ID), clientId: real(process.env.GOOGLE_CLIENT_ID), clientSecret: real(process.env.GOOGLE_CLIENT_SECRET), refreshToken: tokenPresent, localOnly: process.env.USE_LOCAL_STORAGE === 'true' };
}
function isDriveConfigured() {
  const value = configuration();
  return !value.localOnly && value.folder && value.clientId && value.clientSecret && value.refreshToken;
}
function getRedirectUrl() {
  return process.env.GOOGLE_REDIRECT_URI?.trim() || 'http://127.0.0.1:8787/oauth/drive/callback';
}
function getOAuth2Client() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const secret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !secret) throw Object.assign(new Error('Complete protected Drive operator setup'), { safe: 'CONFIGURATION_MISSING' });
  return new google.auth.OAuth2(clientId, secret, getRedirectUrl());
}
function getDriveClient() {
  const token = refreshToken();
  if (!token) throw Object.assign(new Error('Complete protected Drive operator setup'), { safe: 'CONFIGURATION_MISSING' });
  const oauth = getOAuth2Client();
  oauth.setCredentials({ refresh_token: token });
  return google.drive({ version: 'v3', auth: oauth });
}
module.exports = { configuration, getDriveClient, getOAuth2Client, getRedirectUrl, isDriveConfigured };
