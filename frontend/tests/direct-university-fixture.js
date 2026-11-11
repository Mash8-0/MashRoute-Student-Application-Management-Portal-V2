// Reconciliation B fixture (synthetic, disposable database only): a student pays RM 10,000 of tuition straight into the university's own account.
// Everything goes through the portal's HTTP workflow (payment account, fee section, proof submitted by staff), so it can be repeated: a proof that
// is already verified is reversed first and an old pending one is rejected, leaving one new proof waiting for the administrator.
import zlib from 'node:zlib';
import { expect } from '@playwright/test';
import { accounts, apiURL, PASSWORD } from './redesign-helpers.js';

export const DIRECT_PAYMENT_APPLICATION = process.env.DIRECT_PAYMENT_APPLICATION_ID || 'preview-application-2';
export const TUITION = '10000';

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1; }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}
// A valid one-pixel PNG whose colour differs on every call, so each proof has its own file hash (the portal refuses a repeated proof).
export function syntheticProof() {
  const header = Buffer.alloc(13); header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4); header.set([8, 2, 0, 0, 0], 8);
  const pixel = Buffer.from([0, ...[0, 1, 2].map(() => Math.floor(Math.random() * 256))]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', zlib.deflateSync(pixel)), chunk('IEND', Buffer.alloc(0))]);
}

export async function prepareDirectUniversityPayment(request) {
  const signIn = async (role) => ({ Authorization: `Bearer ${(await (await request.post(`${apiURL}/auth/login`, { data: { email: accounts[role], password: PASSWORD } })).json()).data.accessToken}` });
  const admin = await signIn('admin'), staff = await signIn('staff');
  const call = async (method, path, options = {}) => {
    const response = await request.fetch(`${apiURL}${path}`, { method, ...options });
    const body = await response.json();
    expect(response.ok(), `${method} ${path} -> ${response.status()} ${body.message || ''}`).toBeTruthy();
    return body.data;
  };

  const application = await call('GET', `/applications/${DIRECT_PAYMENT_APPLICATION}`, { headers: admin });
  const existing = await call('GET', '/emgs-payments/accounts?currency=MYR', { headers: admin });
  const account = existing.find((row) => row.accountType === 'UNIVERSITY_ACCOUNT' && row.universityId === application.universityId && row.isActive !== false && !row.archivedAt)
    || await call('POST', '/emgs-payments/accounts', { headers: admin, data: { accountType: 'UNIVERSITY_ACCOUNT', universityId: application.universityId, label: 'Synthetic university tuition account', accountHolderName: application.university?.name || 'Synthetic University', bankName: 'Synthetic Bank', accountNumber: '0011223344', currency: 'MYR' } });

  const before = (await call('GET', `/student-payments/applications/${DIRECT_PAYMENT_APPLICATION}`, { headers: admin })).find((row) => row.sectionType === 'INITIAL_UNIVERSITY');
  for (const transaction of before?.transactions || []) {
    if (transaction.status === 'VERIFIED') await call('POST', `/student-payments/transactions/${transaction.id}/reverse`, { headers: admin, data: { reason: 'Synthetic fixture reset before the direct-to-university check' } });
    else if (['PROOF_UPLOADED', 'UNDER_REVIEW'].includes(transaction.status)) await call('POST', `/student-payments/transactions/${transaction.id}/reject`, { headers: admin, data: { reason: 'Synthetic fixture reset', requestNewProof: false } });
  }
  // A section that has ever had a verified payment cannot be rewritten (its allocations still point at the fee lines), so an existing one that
  // already matches is reused after the reversal above.
  const reusable = before && before.destinationAccountId === account.id && before.totals?.totalPayable === `${TUITION}.00`;
  const section = reusable ? before : await call('POST', `/student-payments/applications/${DIRECT_PAYMENT_APPLICATION}/sections`, { headers: admin, data: { sectionType: 'INITIAL_UNIVERSITY', currency: 'MYR', dueDate: '2027-01-15', destinationAccountId: account.id, lines: [{ feeCode: 'TUITION_FEE', description: 'Tuition fee', amount: TUITION, sstTreatment: 'NO_SST' }] } });
  const transaction = await call('POST', `/student-payments/sections/${section.id}/proofs`, {
    headers: staff,
    multipart: { file: { name: 'synthetic-direct-university-proof.png', mimeType: 'image/png', buffer: syntheticProof() }, amount: TUITION, currency: 'MYR', paymentMethod: 'UNIVERSITY_DIRECT_PAYMENT', paidBy: 'STUDENT', paymentDate: new Date().toISOString().slice(0, 10), transactionReference: `SYNTHETIC-DIRECT-${Date.now()}` },
  });
  return { application, account, section, transaction, admin };
}
