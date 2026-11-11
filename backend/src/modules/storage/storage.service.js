const fs = require('node:fs/promises');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const prisma = require('../../config/database');
const { uploadsRoot, privatePath } = require('../../config/storage');
const { getDriveClient, isDriveConfigured } = require('../../config/drive');
const { category: errorCategory } = require('../integrations/providerErrors');
const rootFolder = () => process.env.GOOGLE_DRIVE_FOLDER_ID?.trim();
const assetUrl = (id) =>
  `${(process.env.PUBLIC_API_URL || process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 3001}`).replace(/\/$/, '')}/uploads/private/${id}`;

async function folderFor(asset, drive, db) {
  if (asset.driveFolderId) {
    await drive.files.get({
      fileId: asset.driveFolderId,
      fields: 'id',
      supportsAllDrives: true,
    });
    return asset.driveFolderId;
  }
  if (!asset.tenantId) throw { safe: 'STORAGE_OWNER_REQUIRED' };
  const key = `tenant:${asset.tenantId}:student:${asset.studentId || 'company'}`;
  let folder = await db.storageFolder.findUnique({ where: { id: key } });
  if (!folder) {
    const ids = await drive.files.generateIds({ count: 1, space: 'drive' });
    try {
      folder = await db.storageFolder.create({
        data: {
          id: key,
          tenantId: asset.tenantId,
          studentId: asset.studentId,
          driveFolderId: ids.data.ids[0],
        },
      });
    } catch (error) {
      if (error.code !== 'P2002') throw error;
      folder = await db.storageFolder.findUnique({ where: { id: key } });
    }
  }
  try {
    await drive.files.get({
      fileId: folder.driveFolderId,
      fields: 'id',
      supportsAllDrives: true,
    });
  } catch (error) {
    if (Number(error.code || error.response?.status) !== 404) throw error;
    try {
      await drive.files.create({
        requestBody: {
          id: folder.driveFolderId,
          name: `tenant-${asset.tenantId}--${asset.studentId ? `student-${asset.studentId}` : 'company'}`,
          mimeType: 'application/vnd.google-apps.folder',
          parents: [rootFolder()],
          appProperties: {
            mashrouteTenantId: asset.tenantId,
            mashrouteStudentId: asset.studentId || '',
            mashrouteFolderKey: key,
          },
        },
        fields: 'id',
        supportsAllDrives: true,
      });
    } catch (error) {
      if (Number(error.code || error.response?.status) !== 409) throw error;
    }
  }
  return folder.driveFolderId;
}
async function syncOne(
  id,
  { db = prisma, drive = getDriveClient(), now = new Date() } = {},
) {
  const lease = await db.storageAsset.updateMany({
    where: {
      id,
      syncStatus: { not: 'SYNCED' },
      OR: [{ syncLeaseUntil: null }, { syncLeaseUntil: { lt: now } }],
    },
    data: {
      syncLeaseUntil: new Date(now.getTime() + 120_000),
      retryCount: { increment: 1 },
    },
  });
  if (!lease.count) return db.storageAsset.findUnique({ where: { id } });
  try {
    let asset = await db.storageAsset.findUnique({ where: { id } });
    if (!asset.tenantId) throw { safe: 'STORAGE_OWNER_REQUIRED' };
    const bytes = await fs.readFile(asset.localPath);
    if (
      bytes.length !== asset.size ||
      crypto.createHash('sha256').update(bytes).digest('hex') !== asset.checksum
    )
      throw { safe: 'LOCAL_CHECKSUM_MISMATCH' };
    const folderId = await folderFor(asset, drive, db);
    if (!asset.driveFileId) {
      const ids = await drive.files.generateIds({ count: 1, space: 'drive' });
      asset = await db.storageAsset.update({
        where: { id },
        data: { driveFileId: ids.data.ids[0], driveFolderId: folderId },
      });
    }
    let remote;
    try {
      remote = (
        await drive.files.get({
          fileId: asset.driveFileId,
          fields: 'id,size,md5Checksum,appProperties',
          supportsAllDrives: true,
        })
      ).data;
    } catch (error) {
      if (Number(error.code || error.response?.status) !== 404) throw error;
      try {
        remote = (
          await drive.files.create({
            requestBody: {
              id: asset.driveFileId,
              name: asset.originalName,
              parents: [folderId],
              appProperties: {
                mashrouteAssetId: asset.id,
                mashrouteTenantId: asset.tenantId,
                mashrouteChecksum: asset.checksum,
              },
            },
            media: { mimeType: asset.mimeType, body: Readable.from(bytes) },
            fields: 'id,size,md5Checksum,appProperties',
            supportsAllDrives: true,
          })
        ).data;
      } catch (error) {
        if (Number(error.code || error.response?.status) !== 409) throw error;
        remote = (
          await drive.files.get({
            fileId: asset.driveFileId,
            fields: 'id,size,md5Checksum,appProperties',
            supportsAllDrives: true,
          })
        ).data;
      }
    }
    const checksum = crypto.createHash('md5').update(bytes).digest('hex');
    if (
      Number(remote.size) !== asset.size ||
      remote.md5Checksum !== checksum ||
      remote.appProperties?.mashrouteAssetId !== asset.id
    )
      throw { safe: 'REMOTE_VERIFICATION_FAILED' };
    return await db.storageAsset.update({
      where: { id },
      data: {
        provider: 'DRIVE',
        syncStatus: 'SYNCED',
        driveFolderId: folderId,
        syncedAt: now,
        retentionUntil: new Date(now.getTime() + 30 * 86400_000),
        syncLeaseUntil: null,
        lastError: null,
      },
    });
  } catch (error) {
    const failed = await db.storageAsset.findUnique({ where: { id } });
    return db.storageAsset.update({
      where: { id },
      data: {
        syncStatus: 'FAILED',
        syncLeaseUntil: new Date(
          now.getTime() +
            Math.min(
              24 * 3600000,
              60000 * 2 ** Math.min(failed.retryCount, 10),
            ),
        ),
        lastError: errorCategory(error),
      },
    });
  }
}
async function upload(file, name, category, context = {}) {
  require('../../security/fileValidation').validateFile(file);
  const id = crypto.randomUUID();
  const extension = path
    .extname(file.originalname || '')
    .replace(/[^.a-zA-Z0-9]/g, '')
    .slice(0, 12);
  const durablePath = privatePath(`${id}${extension}`);
  let asset;
  try {
    await fs.copyFile(file.path, durablePath);
    await fs.chmod(durablePath, 0o600);
    const bytes = await fs.readFile(durablePath);
    asset = await prisma.storageAsset.create({
      data: {
        id,
        tenantId: context.tenantId || null,
        studentId: context.studentId || null,
        applicationId: context.applicationId || null,
        originalUrl: assetUrl(`${id}${extension}`),
        localPath: durablePath,
        originalName: name || file.originalname,
        mimeType: file.mimetype,
        size: bytes.length,
        checksum: crypto.createHash('sha256').update(bytes).digest('hex'),
        category,
        driveFolderId: context.existingFolderId || null,
      },
    });
  } catch (error) {
    await fs.unlink(durablePath).catch(() => {});
    throw error;
  }
  // Sync is resumable and runs outside the upload request. A durable local save is already complete.
  // Temporary upload is no longer needed once the durable copy and metadata exist.
  // The caller owns its source. Legacy records can still reference that path;
  // only an upload controller that owns a new temporary file may remove it.
  return {
    fileUrl: asset.originalUrl,
    driveFileId: asset.syncStatus === 'SYNCED' ? asset.driveFileId : null,
    driveFolderId: asset.driveFolderId,
    viewUrl: asset.originalUrl,
    storageAssetId: asset.id,
    provider: asset.provider,
    syncStatus: asset.syncStatus,
  };
}
async function syncPending({ db = prisma, drive, limit = 20 } = {}) {
  if (!drive && !isDriveConfigured()) return { disabled: true };
  const now = new Date();
  const rows = await db.storageAsset.findMany({
    where: {
      tenantId: { not: null },
      syncStatus: { in: ['PENDING', 'FAILED'] },
      retryCount: { lt: 20 },
      OR: [{ syncLeaseUntil: null }, { syncLeaseUntil: { lt: now } }],
    },
    orderBy: { updatedAt: 'asc' },
    take: limit,
  });
  const results = [];
  for (const row of rows)
    results.push(
      await syncOne(row.id, { db, drive: drive || getDriveClient(), now }),
    );
  return {
    processed: results.length,
    synced: results.filter((row) => row.syncStatus === 'SYNCED').length,
  };
}
async function bindAsset(fileUrl, tenantId, db = prisma) {
  return db.storageAsset.updateMany({
    where: { originalUrl: fileUrl, tenantId: null },
    data: { tenantId },
  });
}
async function discardUnboundUpload(upload, db = prisma) {
  if (!upload?.storageAssetId) return;
  const asset = await db.storageAsset.findFirst({ where: { id: upload.storageAssetId, tenantId: null, driveFileId: null } });
  if (!asset) return;
  // Only a just-created, unowned local upload is eligible; business assets are retained.
  const removed = await db.storageAsset.deleteMany({ where: { id: asset.id, tenantId: null, driveFileId: null } });
  if (removed.count) await fs.unlink(asset.localPath).catch(error => { if (error.code !== 'ENOENT') throw error; });
}
module.exports = {
  upload,
  syncOne,
  syncPending,
  bindAsset,
  discardUnboundUpload,
  folderFor,
  uploadsRoot,
};
