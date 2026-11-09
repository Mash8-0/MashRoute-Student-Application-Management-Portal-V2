const path = require('path');

const EVENT_TYPE = 'OFFER_LETTER_ISSUED';
const DEFAULT_LOGO_URL = 'https://mashroute.com/email-assets/mashroute-logo.png';
const DEFAULT_ILLUSTRATION_URL = 'https://mashroute.com/email-assets/offer-letter-issued.png';
const DEFAULT_MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function cleanHeader(value, fallback) {
  const cleaned = String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
  return cleaned || fallback;
}

function cleanFilePart(value, fallback = 'Student') {
  const cleaned = String(value ?? '')
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return cleaned || fallback;
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function passportOrStudentId(props) {
  return cleanHeader(props.passportNumber, props.studentId);
}

function buildSubject(props) {
  return `Notification: Offer Letter Received — ${cleanHeader(props.studentName, 'Student')} | ${passportOrStudentId(props)}`;
}

function buildSalutation(props) {
  const name = cleanHeader(props.recipientName, 'Sir/Madam');
  if (props.recipientType !== 'STUDENT') return name;
  if (props.studentGender === 'MALE') return `Mr. ${name}`;
  if (props.studentGender === 'FEMALE') return `Ms. ${name}`;
  return name;
}

function offerLetterFilename(props) {
  const student = cleanFilePart(props.studentName);
  const identifier = cleanFilePart(passportOrStudentId(props), 'Student-ID');
  return `Offer-Letter-${student}-${identifier}.pdf`;
}

function normalizeProps(input) {
  const props = {
    ...input,
    recipientName: cleanHeader(input.recipientName, 'Sir/Madam'),
    studentName: cleanHeader(input.studentName, 'Student'),
    passportNumber: passportOrStudentId(input),
    programmeName: cleanHeader(input.programmeName, 'Not specified'),
    campusName: cleanHeader(input.campusName, 'Not specified'),
    senderName: cleanHeader(input.senderName, 'MashRoute'),
    senderDesignation: cleanHeader(input.senderDesignation, ''),
    tenantName: cleanHeader(input.tenantName, 'MashRoute'),
    logoUrl: (/^https:\/\//i.test(String(input.logoUrl || '')) || input.logoUrl === 'cid:tenant-logo') ? input.logoUrl : DEFAULT_LOGO_URL,
    illustrationUrl: /^https:\/\//i.test(String(input.illustrationUrl || '')) || process.env.NODE_ENV !== 'production' ? String(input.illustrationUrl || DEFAULT_ILLUSTRATION_URL) : DEFAULT_ILLUSTRATION_URL,
    secureUrl: /^https:\/\//i.test(String(input.secureUrl || '')) || process.env.NODE_ENV !== 'production' ? String(input.secureUrl || '') : '',
    attachmentIncluded: input.attachmentIncluded !== false,
    attachmentFileName: cleanHeader(input.attachmentFileName, offerLetterFilename(input)),
    attachmentMimeType: cleanHeader(input.attachmentMimeType, 'application/pdf'),
  };
  return props;
}

function renderHtml(input) {
  const p = normalizeProps(input); const e = escapeHtml;
  return `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="font-family:Arial,sans-serif;line-height:1.6;color:#17243b"><div style="max-width:600px;margin:auto;padding:24px"><p>Dear <strong>${e(input.recipientSalutation || buildSalutation(p))}</strong>,</p><p><strong>Congratulations!</strong> We are pleased to inform you that the Offer Letter for the following student has been issued.</p><p><strong>Student Details</strong></p><p><strong>Student Name:</strong> ${e(p.studentName)}<br><strong>Passport No.:</strong> ${e(p.passportNumber)}<br><strong>Programme:</strong> ${e(p.programmeName)}<br><strong>Campus:</strong> ${e(p.campusName)}</p><blockquote><strong>Please find the attached Offer Letter for your reference.</strong></blockquote><p>The official Offer Letter is also attached to this email.</p><p>If you have any questions or require further assistance, please contact the responsible agent or MashRoute support team.</p><p>Kind regards,<br><strong>${e(p.senderName)}</strong><br>${e(p.senderDesignation)}<br><strong>MashRoute</strong><br>${e(p.tenantName)}</p><p><em>This is an automated notification. Please do not share the Offer Letter or student information with unauthorized persons.</em></p></div></body></html>`;
}

function renderText(input) {
  const p = normalizeProps(input);
  return `Dear ${input.recipientSalutation || buildSalutation(p)},

Congratulations! We are pleased to inform you that the Offer Letter for the following student has been issued.

Student Details

Student Name: ${p.studentName}
Passport No.: ${p.passportNumber}
Programme: ${p.programmeName}
Campus: ${p.campusName}

Please find the attached Offer Letter for your reference.

The official Offer Letter is also attached to this email.

If you have any questions or require further assistance, please contact the responsible agent or MashRoute support team.

Kind regards,
${p.senderName}
${p.senderDesignation}
MashRoute
${p.tenantName}

This is an automated notification. Please do not share the Offer Letter or student information with unauthorized persons.`;
}

function validateAttachment(document, file) {
  if (!document || document.type !== 'OFFER_LETTER' || document.status !== 'UPLOADED' || !document.isActive || document.deletedAt) {
    throw Object.assign(new Error('A completed Offer Letter document is required'), { code: 'INVALID_DOCUMENT', permanent: true });
  }
  if (document.mimeType !== 'application/pdf' || file?.mimetype !== 'application/pdf') {
    throw Object.assign(new Error('The Offer Letter must be a PDF'), { code: 'INVALID_MIME_TYPE', permanent: true });
  }
  const limit = Number(process.env.OFFER_LETTER_EMAIL_MAX_BYTES) || DEFAULT_MAX_ATTACHMENT_BYTES;
  if (!file?.buffer?.length) throw Object.assign(new Error('The Offer Letter file is missing'), { code: 'MISSING_FILE', permanent: true });
  if (file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw Object.assign(new Error('The Offer Letter file content is not a valid PDF'), { code: 'INVALID_PDF', permanent: true });
  }
  if (file.buffer.length > limit) throw Object.assign(new Error('Offer Letter exceeds attachment size limit; no notification was sent'), { code: 'ATTACHMENT_TOO_LARGE', permanent: true });
  return { attachmentIncluded: true, limit };
}

module.exports = {
  EVENT_TYPE, DEFAULT_LOGO_URL, DEFAULT_ILLUSTRATION_URL, buildSubject, buildSalutation, offerLetterFilename,
  normalizeProps, renderHtml, renderText, validateAttachment, escapeHtml, cleanHeader,
};
