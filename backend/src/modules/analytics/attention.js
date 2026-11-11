const prisma = require('../../config/database');
const { profileCompletion } = require('../students/profileRules');

// What a tenant administrator should look at first: applications that are still moving but whose student's profile has gaps,
// with the exact missing documents and sections (the same checks the student profile itself uses, so the list and the profile
// can never disagree). Terminal applications are left out. Everything is computed in a handful of queries, not one per student.
const SHOWN = 25;
const SCANNED = 300;
const FINISHED = ['COMPLETED', 'REJECTED'];
// Later stages first: a missing passport matters more once the application is with the university or EMGS.
const STAGE_ORDER = ['DRAFT', 'SUBMITTED', 'ACCEPTED', 'AWAITING_VERIFICATION', 'SENT_TO_UNIVERSITY', 'LOE_PROCESSING', 'LOE_APPROVED', 'PAYMENT_PENDING', 'AWAITING_OFFER_LETTER', 'OFFER_LETTER_ISSUED', 'EMGS_SUBMITTED', 'EMGS_PROCESSING', 'EMGS_APPROVED', 'EVAL_APPROVED', 'VISA_APPROVED', 'AIRPORT_CLEARANCE'];
const rank = (status) => Math.max(0, STAGE_ORDER.indexOf(status));

async function attention(tenantId) {
  const asOf = new Date();
  if (!tenantId) return { asOf, total: 0, scanned: 0, shown: 0, items: [] };
  const applications = await prisma.application.findMany({
    where: { tenantId, deletedAt: null, status: { notIn: FINISHED }, student: { deletedAt: null } },
    orderBy: { updatedAt: 'asc' },
    take: SCANNED,
    select: { id: true, referenceNo: true, status: true, program: true, updatedAt: true, studentId: true, university: { select: { name: true } }, student: true },
  });
  const studentIds = [...new Set(applications.map((application) => application.studentId))];
  const [documents, englishAttempts] = studentIds.length ? await Promise.all([
    prisma.document.findMany({
      where: { tenantId, studentId: { in: studentIds }, deletedAt: null },
      select: { id: true, studentId: true, type: true, status: true, fileUrl: true, isActive: true, deletedAt: true, englishAttemptId: true },
    }),
    prisma.englishAttempt.findMany({ where: { tenantId, studentId: { in: studentIds }, archivedAt: null } }),
  ]) : [[], []];
  const by = (rows) => rows.reduce((map, row) => map.set(row.studentId, [...(map.get(row.studentId) || []), row]), new Map());
  const documentsOf = by(documents), attemptsOf = by(englishAttempts);

  const completion = new Map(); // one answer per student, however many applications they have
  const items = [];
  for (const application of applications) {
    if (!completion.has(application.studentId)) completion.set(application.studentId, profileCompletion(application.student, documentsOf.get(application.studentId) || [], attemptsOf.get(application.studentId) || []));
    const result = completion.get(application.studentId);
    if (result.isComplete && !result.warnings.length) continue;
    items.push({
      applicationId: application.id,
      referenceNo: application.referenceNo,
      status: application.status,
      program: application.program,
      university: application.university?.name || null,
      updatedAt: application.updatedAt,
      student: { id: application.studentId, fullName: application.student.fullName },
      percent: result.percent,
      issues: result.issues,
      warnings: result.warnings,
    });
  }
  items.sort((a, b) => rank(b.status) - rank(a.status) || new Date(a.updatedAt) - new Date(b.updatedAt));
  return { asOf, total: items.length, scanned: applications.length, shown: Math.min(items.length, SHOWN), items: items.slice(0, SHOWN) };
}

module.exports = { attention, SHOWN, SCANNED };
