const path = require('node:path');
const storage = require('../modules/storage/storage.service');
const clean = value => String(value).replace(/[/\\?%*:|"<>]/g, '-').trim();
const uploadToDrive = (file, category = 'uploads', context = {}) => storage.upload(file, file.originalname, category, context);
const uploadStudentDocument = (file, title, folderName, existingFolderId = null, context = {}) => storage.upload(file, `${clean(title)}${path.extname(file.originalname)}`, 'student-document', { ...context, existingFolderId });
const uploadNamedDocument = (file, title, folderName, existingFolderId = null, context = {}) => storage.upload(file, `${clean(title)}${path.extname(file.originalname)}`, 'application-document', { ...context, existingFolderId });
async function deleteFromDrive(id) {
  // Deletion is intentionally limited to an app-owned object. Business-file deletion remains soft deletion.
  if (!id || !require('../config/drive').isDriveConfigured()) return;
  const asset = await require('../config/database').storageAsset.findUnique({ where: { driveFileId: id } });
  if (!asset) return;
  await require('../config/drive').getDriveClient().files.delete({ fileId: id, supportsAllDrives: true });
}
module.exports = { uploadToDrive, uploadStudentDocument, uploadNamedDocument, deleteFromDrive };
