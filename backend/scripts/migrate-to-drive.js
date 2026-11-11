#!/usr/bin/env node
// Register legacy local files for the existing private/resumable sync worker.
// Never replace business URLs, publicIds or Drive IDs; preserve local files.
require('dotenv').config();
const path = require('node:path'), fs = require('node:fs/promises'), crypto = require('node:crypto');
const { uploadsRoot, legacyRoot } = require('../src/config/storage');
const references = [
  ['document', ['fileUrl']],
  ['application', ['offerLetterUrl', 'paymentProofUrl', 'evisaUrl', 'emgsApprovalUrl', 'evalApprovalUrl', 'flightTicketUrl', 'tuitionProofUrl', 'mdacProofUrl']],
  ['lOE', ['fileUrl', 'uploadedFileUrl']], ['invoice', ['pdfUrl']], ['financeEvidence', ['fileUrl']],
  ['paymentSectionTransaction', ['proofFileUrl']], ['emgsPaymentTransaction', ['proofFileUrl']],
  ['agentCommission', ['agentInvoiceUrl']], ['tenant', ['logo', 'verificationDocUrl']], ['university', ['logo']],
];
const mimeTypes = { '.pdf':'application/pdf', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.doc':'application/msword', '.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
const { localRelative } = require('../src/security/localStoragePath');
async function inspectFile(relative, roots = [uploadsRoot, legacyRoot]) {
  for (const root of [...new Set(roots)]) {
    try {
      const realRoot = await fs.realpath(root), real = await fs.realpath(path.resolve(root, relative));
      if (!real.startsWith(realRoot + path.sep) || real !== path.resolve(realRoot, relative)) throw Error('UNSAFE_PATH');
      const mimeType = mimeTypes[path.extname(real).toLowerCase()];
      require('../src/security/fileValidation').validateFile({ path: real, mimetype: mimeType });
      const bytes = await fs.readFile(real);
      return { localPath:real, originalName:path.basename(real), mimeType, size:bytes.length, checksum:crypto.createHash('sha256').update(bytes).digest('hex') };
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  throw Error('MISSING_FILE');
}
async function inventory(db, { origins = require('../src/security/localStoragePath').allowedOrigins(), roots, tenantId } = {}) {
  const groups = new Map(), existingByCanonical = new Map();
  for (const asset of await db.storageAsset.findMany()) {
    let relative;try{relative=localRelative(asset.originalUrl,origins);}catch{continue;}
    if (!relative) continue;
    const canonical=`/uploads/${relative}`;
    if (!existingByCanonical.has(canonical))existingByCanonical.set(canonical,[]);
    existingByCanonical.get(canonical).push(asset);
  }
  // Retained/deleted records still own business-file history. Check ownership across all tenants.
  for (const [model, fields] of references) for (const row of await db[model].findMany()) for (const field of fields) {
    const url = row[field]; let relative, problem;
    try { relative = localRelative(url, origins); } catch (error) { problem = error.message; }
    if (!relative && !problem) continue;
    const canonical = relative ? `/uploads/${relative}` : url;
    const ref = { model, id:row.id, field, originalUrl:url, remoteId:(model === 'tenant' ? field === 'logo' ? row.settings?.logoDriveFileId : row.settings?.verificationDocId : row.publicId || row.driveFileId || row.proofPublicId) || null, tenantId:model === 'tenant' ? row.id : row.tenantId, studentId:row.studentId || null, applicationId:model === 'application' ? row.id : row.applicationId || null };
    if (!groups.has(canonical)) groups.set(canonical, { originalUrl:canonical, relative, problem, references:[] });
    groups.get(canonical).references.push(ref);
  }
  const result = [];
  for (const item of groups.values()) {
    if (tenantId && !item.references.some(ref => ref.tenantId === tenantId)) continue;
    const owners = [...new Set(item.references.map(ref => ref.tenantId))];
    item.key = item.references.map(ref => `${ref.model}:${ref.id}:${ref.field}`).sort()[0];
    item.tenantId = owners.length === 1 ? owners[0] : null;
    item.status = item.problem || (!item.tenantId ? 'AMBIGUOUS_OWNER' : item.references.some(ref => ref.remoteId) ? 'REMOTE_ID_REQUIRES_REVIEW' : 'READY');
    if (item.status === 'READY') {
      const matches = existingByCanonical.get(item.originalUrl) || [];
      if (matches.length > 1) { item.status='EXISTING_ALIASES_REQUIRE_REVIEW';result.push(item);continue; }
      const existing = matches[0];
      if (existing) { item.status = existing.tenantId === item.tenantId ? 'REGISTERED' : 'OWNER_REQUIRES_REVIEW'; item.assetId = existing.id; item.syncStatus = existing.syncStatus; }
      else try { Object.assign(item, await inspectFile(item.relative, roots)); } catch (error) { item.status = error.message || 'INVALID_FILE'; }
    }
    result.push(item);
  }
  return result.sort((a,b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
}
async function register(db, rows, operatorId) {
  const result = [];
  for (const row of rows.filter(row => row.status === 'READY')) {
    const bytes = await fs.readFile(row.localPath);
    if (bytes.length !== row.size || crypto.createHash('sha256').update(bytes).digest('hex') !== row.checksum) throw Error(`SOURCE_CHANGED: ${row.key}`);
    const asset = await db.$transaction(async tx => {
      // Re-read the full ownership plan under Serializable isolation before registering.
      const fresh = (await inventory(tx)).find(item => item.originalUrl === row.originalUrl);
      if (!fresh || fresh.tenantId !== row.tenantId || !['READY','REGISTERED'].includes(fresh.status) || fresh.status === 'READY' && fresh.checksum !== row.checksum) throw Error('SOURCE_REQUIRES_REVIEW');
      for (const ref of row.references) {
        const source = await tx[ref.model].findUnique({where:{id:ref.id}});
        if (!source || source[ref.field] !== ref.originalUrl || (ref.model === 'tenant' ? source.id : source.tenantId) !== row.tenantId) throw Error('SOURCE_CHANGED');
      }
      const owner = fresh.references.find(ref => ref.studentId || ref.applicationId) || fresh.references[0];
      const existing = fresh.assetId ? await tx.storageAsset.findUnique({where:{id:fresh.assetId}}) : null;
      if (existing) {
        if (existing.tenantId !== row.tenantId || existing.checksum !== row.checksum) throw Error('EXISTING_ASSET_REQUIRES_REVIEW');
        return existing;
      }
      const created = await tx.storageAsset.create({ data:{ tenantId:row.tenantId, studentId:owner.studentId, applicationId:owner.applicationId, originalUrl:row.originalUrl, localPath:row.localPath, originalName:row.originalName, mimeType:row.mimeType, size:row.size, checksum:row.checksum, category:'legacy-private-migration' } });
      await tx.activityLog.create({ data:{ tenantId:row.tenantId, userId:operatorId, action:'STORAGE_REGISTERED', entity:'StorageAsset', entityId:created.id, newValue:{ checksum:row.checksum, references:row.references.map(ref => `${ref.model}:${ref.id}:${ref.field}`), preservesBusinessReferences:true } } });
      return created;
    }, {isolationLevel:'Serializable',timeout:60000});
    result.push({ key:row.key, assetId:asset.id, syncStatus:asset.syncStatus });
  }
  return result;
}
async function main() {
  const db = require('../src/config/database');
  try {
    const args = process.argv.slice(2), value = key => args.includes(key) ? args[args.indexOf(key)+1] : undefined;
    const tenantId = value('--tenant-id'), apply = args.includes('--apply'), operatorId = value('--operator-id');
    const limit = Number(value('--limit') || 100), after = value('--after') || '';
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw Error('--limit must be 1–1000');
    if (apply) {
      if (!tenantId || !operatorId) throw Error('--apply requires --tenant-id and --operator-id');
      const actor = await db.user.findFirst({ where:{ id:operatorId, isActive:true, deletedAt:null } });
      if (!actor || !(actor.role === 'SUPER_ADMIN' || actor.role === 'TENANT_ADMIN' && actor.tenantId === tenantId)) throw Error('AUTHORIZED_OPERATOR_REQUIRED');
    }
    const origins = [...new Set([process.env.PUBLIC_API_URL, process.env.BACKEND_URL, 'http://localhost:3001', 'http://127.0.0.1:3001'].filter(Boolean).map(url => new URL(url).origin))];
    const all = await inventory(db, { origins, tenantId }), selected = all.filter(row => row.key > after).slice(0,limit);
    const registered = apply ? await register(db, selected, operatorId) : [];
    console.log(JSON.stringify({ dryRun:!apply, counts:all.reduce((out,row) => (out[row.status]=(out[row.status]||0)+1,out),{}), rows:selected.map(({ key, tenantId:owner, status, size, checksum, assetId, syncStatus }) => ({ key, tenantId:owner, status, size, checksum, assetId, syncStatus })), registered, nextCursor:selected.at(-1)?.key || null, nextAction:'Review unresolved files. Registered files remain local and pending. Run storage:sync -- --apply separately for authorized Drive sync. Business URLs and Drive IDs were preserved.' },null,2));
    if (selected.some(row => !['READY','REGISTERED'].includes(row.status))) process.exitCode = 2;
  } finally { await db.$disconnect(); }
}
if (require.main === module) main().catch(error => { console.error(error.message || 'Migration failed'); process.exitCode = 1; });
module.exports = { localRelative, inspectFile, inventory, register };
