const { Resend } = require('resend');
const prisma = require('../config/database');



function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function retryAfter(value){if(!value)return 0;const seconds=Number(value);return Number.isFinite(seconds)?Math.max(0,seconds*1000):Math.max(0,new Date(value).getTime()-Date.now())||0;}

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function getResendClient() {
  if (!process.env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY is missing');
  }
  return new Resend(process.env.RESEND_API_KEY);
}

async function sendNotificationEmail({ to, subject, html, text, from, replyTo, attachments, idempotencyKey }) {
  if(process.env.OUTBOUND_MESSAGING_ENABLED!=='true')throw Object.assign(new Error('Outbound messaging is disabled'),{safe:'OUTBOUND_DISABLED'});
  const recipient = normalizeEmail(to);
  if (!recipient) throw new Error('Recipient email is required');
  if (!isValidEmail(recipient)) throw new Error('Invalid recipient email');
  if (!subject) throw new Error('Email subject is required');

  await require('../modules/integrations/integration.service').ensureSenderReady(from || process.env.MAIL_FROM);
  if (!idempotencyKey) throw Object.assign(new Error('A stable delivery identity is required'), {safe: 'DELIVERY_ID_REQUIRED'});
  const resend = getResendClient();
  const { data, error, headers } = await resend.emails.send({
    from: from || process.env.MAIL_FROM,
    ...(replyTo && { replyTo }),
    to: recipient,
    subject,
    html,
    text,
    ...(attachments?.length && { attachments }),
  }, idempotencyKey ? { idempotencyKey } : undefined);

  if (error) {
    console.error('Resend email error:', {
      code: error.name,
      name: error.name,
    });
    throw Object.assign(new Error('Email provider rejected the request'),{status:error.statusCode,code:error.name,retryAfterMs: retryAfter(headers?.['retry-after'])});
  }

  return data;
}

async function resolveStudentCommunicationSender(studentId, tenantId, db = prisma) {
  const student = await db.student.findFirst({ where: { id: studentId, tenantId, deletedAt: null }, include: { sourceAgent: true, assignedStaff: true, tenant: true } });
  if (!student) throw { safe: 'RECIPIENT_UNAVAILABLE' };
  const tenant = student.tenant || await db.tenant.findUnique({ where: { id: tenantId } });
  const policy = tenant.settings?.communicationSenderPolicy || 'RESPONSIBLE_STAFF';
  const staff = student.assignedStaff?.isActive && !student.assignedStaff.deletedAt ? student.assignedStaff.email : null;
  const agent = student.sourceAgent?.status === 'ACTIVE' ? student.sourceAgent.email : null;
  const replyTo = (policy === 'SOURCE_AGENT' ? agent : policy === 'RESPONSIBLE_STAFF' ? staff : tenant.email) || tenant.email;
  const address = process.env.STUDENT_MAIL_ADDRESS || process.env.MAIL_FROM?.match(/<([^>]+)>/)?.[1] || process.env.MAIL_FROM;
  let branding={};if(tenant.logo){try{const bytes=await require('../security/privateFiles').readStoredFile({fileUrl:tenant.logo,tenantId});const png=bytes.subarray(1,4).toString()==='PNG',jpeg=bytes[0]===255&&bytes[1]===216;if(bytes.length<=200000&&(png||jpeg))branding={logoBytes:bytes.toString('base64'),logoMime:png?'image/png':'image/jpeg'};}catch{/* Company name remains available if a historical logo cannot be read. */}}
  return { ...branding, from: `${tenant.name.replace(/[<>\r\n"]/g, '')} <${address}>`, ...(isValidEmail(replyTo) ? { replyTo } : {}), policy, companyName: tenant.name };
}

async function sendNotificationEmailSafe({ recipients, subject, html, text, attachments }) {
  const uniqueRecipients = [
    ...new Set((recipients || []).map(normalizeEmail).filter(isValidEmail)),
  ];
  const results = [];

  for (let index = 0; index < uniqueRecipients.length; index += 1) {
    const email = uniqueRecipients[index];
    // Resend's default API limit is two requests per second. Space batch
    // recipients so one application event cannot trigger avoidable 429s.
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, 550));
    try {
      const result = await sendNotificationEmail({ to: email, subject, html, text, attachments });
      results.push({ email, success: true, result });
    } catch (error) {
      console.error('Email notification failed:', {
        code: error.name,
      });
      results.push({ email, success: false, error: error.message });
    }
  }

  return results;
}

module.exports = {
  isValidEmail,
  sendNotificationEmail,
  sendNotificationEmailSafe,
  resolveStudentCommunicationSender,
};
