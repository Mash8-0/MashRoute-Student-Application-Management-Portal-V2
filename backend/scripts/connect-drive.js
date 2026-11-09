#!/usr/bin/env node
// Run locally as an authorized server operator; use SSH port forwarding for a remote host.
require('dotenv').config();
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { getOAuth2Client, getRedirectUrl } = require('../src/config/drive');
async function main() {
  const destination = process.env.GOOGLE_REFRESH_TOKEN_FILE;
  if (!destination || !path.isAbsolute(destination) || destination.startsWith(path.resolve(__dirname, '../..') + path.sep)) throw new Error('Set GOOGLE_REFRESH_TOKEN_FILE to an absolute private path outside this release.');
  const redirect = new URL(getRedirectUrl());
  if (!['localhost', '127.0.0.1'].includes(redirect.hostname) || redirect.protocol !== 'http:' || !redirect.port) throw new Error('Operator setup requires an exact registered loopback redirect URI with a port. Use an SSH tunnel for a remote host.');
  const oauth = getOAuth2Client();
  const { codeVerifier, codeChallenge } = await oauth.generateCodeVerifierAsync();
  const state = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + 5 * 60_000;
  let consumed = false;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, redirect.origin);
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'GET' || url.pathname !== redirect.pathname || consumed || Date.now() > expires || url.searchParams.get('state') !== state) { res.writeHead(400); res.end('Invalid or expired connection request.'); return; }
    consumed = true;
    try {
      if (!url.searchParams.get('code') || url.searchParams.has('error')) throw new Error('Consent was not completed');
      const result = await oauth.getToken({ code: url.searchParams.get('code'), codeVerifier, redirect_uri: redirect.href });
      if (!result.tokens.refresh_token) throw new Error('No refresh credential returned; existing credentials were preserved.');
      await fs.mkdir(path.dirname(destination), { recursive: true, mode: 0o700 });
      const temporary = `${destination}.${crypto.randomUUID()}.tmp`;
      await fs.writeFile(temporary, result.tokens.refresh_token + '\n', { mode: 0o600, flag: 'wx' });
      await fs.rename(temporary, destination);
      res.end('Connection saved securely. Close this window and run the platform diagnostic.');
      process.stdout.write('Drive credential saved to the configured private file. No token is displayed.\n');
    } catch { res.writeHead(400); res.end('Connection could not be saved. Existing credentials remain unchanged. Retry the operator setup.'); process.exitCode = 1; }
    finally { server.close(); clearTimeout(timer); }
  });
  await new Promise(resolve => server.listen(Number(redirect.port), '127.0.0.1', resolve));
  const timer = setTimeout(() => { server.close(); process.stderr.write('Connection request expired.\n'); }, 5 * 60_000);
  const scope = process.argv.includes('--new-files-only') ? 'https://www.googleapis.com/auth/drive.file' : 'https://www.googleapis.com/auth/drive';
  const url = oauth.generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: [scope], state, code_challenge: codeChallenge, code_challenge_method: 'S256' });
  process.stdout.write(`Open this one-use authorization URL in the operator browser (expires in five minutes):\n${url}\n`);
}
main().catch(error => { process.stderr.write(error.message.includes('GOOGLE_') || error.message.includes('Operator setup') ? error.message + '\n' : 'Protected Drive setup failed. Check local operator configuration.\n'); process.exitCode = 1; });
