const access = require('../../security/access');

// Attachments are optional for status updates. When supplied, keep the same
// application ownership and active-document checks as required uploads.
async function optionalApplicationDocument(actor, tenantId, application, documentId, db) {
  if (documentId === undefined || documentId === null || documentId === '') return null;
  if (typeof documentId !== 'string') access.fail('Invalid document selection', 400);
  const document = await access.document(actor, tenantId, documentId, db);
  if (document.applicationId !== application.id || document.studentId !== application.studentId || !document.isActive || document.deletedAt) {
    access.fail('Choose an active document from this application', 400);
  }
  return document;
}

module.exports = { optionalApplicationDocument };
