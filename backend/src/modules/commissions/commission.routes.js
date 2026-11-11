const express = require('express');
const router = express.Router();
const multer = require('../../middleware/multipart');
const prisma = require('../../config/database');
const ApiResponse = require('../../utils/apiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth.middleware');
const { tenantContext } = require('../../middleware/tenant.middleware');
const { logActivity } = require('../../middleware/activityLog.middleware');
const { uploadToDrive } = require('../../services/driveUpload');
const upload = multer({ dest: 'uploads/temp', limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (_r, f, cb) => cb(null, ['application/pdf','image/jpeg','image/png'].includes(f.mimetype)) });

function maskName(name) { return String(name || '').split(/\s+/).map((part) => part.length < 2 ? '*' : `${part[0]}${'*'.repeat(Math.min(part.length - 1, 6))}`).join(' '); }
async function linkedAgent(req) {
  const agent = await prisma.agent.findFirst({ where: { tenantId: req.user.tenantId, linkedUserId: req.user.id, type: 'REGISTERED_AGENT', status: 'ACTIVE' } });
  if (!agent) throw { statusCode: 403, message: 'Agent portal access is unavailable' }; return agent;
}
const publicSelect = { id: true, commissionType: true, currency: true, agentCommission: true, bonusAmount: true, eligibilityMilestone: true, status: true, expectedPayoutDate: true, paidAt: true, paymentReference: true, agentInvoiceUrl: true, createdAt: true, university: { select: { id: true, name: true } } };

router.use(authenticate, tenantContext);
router.get('/mine', authorize('REGISTERED_AGENT'), asyncHandler(async (req, res) => {
  const agent = await linkedAgent(req); const page = Math.max(parseInt(req.query.page) || 1, 1); const limit = Math.min(parseInt(req.query.limit) || 15, 50);
  const where = { tenantId: req.tenantId, agentId: agent.id, ...(req.query.status && { status: req.query.status }) };
  const [rows, total] = await Promise.all([prisma.agentCommission.findMany({ where, select: publicSelect, skip: (page-1)*limit, take: limit, orderBy: { createdAt: 'desc' } }), prisma.agentCommission.count({ where })]);
  return ApiResponse.paginated(res, rows.map((r) => ({ ...r, application:null, student: { reference:'Historical entitlement', name:'Historical entitlement' } })), { page, limit, total, totalPages: Math.ceil(total/limit) });
}));
router.get('/mine/:id', authorize('REGISTERED_AGENT'), asyncHandler(async (req, res) => {
  const agent = await linkedAgent(req); const row = await prisma.agentCommission.findFirst({ where: { id: req.params.id, tenantId: req.tenantId, agentId: agent.id }, select: publicSelect });
  if (!row) throw { statusCode: 404, message: 'Commission not found' }; row.application=null;row.student={reference:'Historical entitlement',name:'Historical entitlement'}; return ApiResponse.success(res, row);
}));
router.post('/mine/:id/invoice', authorize('REGISTERED_AGENT'), upload.single('file'), logActivity('UPLOAD_INVOICE', 'AgentCommission'), asyncHandler(async (req, res) => {
  const agent = await linkedAgent(req); const row = await prisma.agentCommission.findFirst({ where: { id: req.params.id, tenantId: req.tenantId, agentId: agent.id, status: { in: ['ELIGIBLE','CLAIM_SUBMITTED'] } } });
  if (!row || !req.file) throw { statusCode: 400, message: 'Eligible commission and valid invoice are required' }; const stored = await uploadToDrive(req.file, 'agent-invoices', { tenantId: req.tenantId, studentId: row.studentId, applicationId: row.applicationId });
  return ApiResponse.success(res, await prisma.agentCommission.update({ where: { id: row.id }, data: { agentInvoiceUrl: stored.fileUrl, status: 'CLAIM_SUBMITTED' }, select: publicSelect }), 'Invoice uploaded');
}));
router.get('/', authorize('TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await prisma.agentCommission.findMany({ where: { tenantId: req.tenantId }, include: { agent: true, student: { select: { id: true, fullName: true } }, university: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } }))));
router.post('/', authorize('TENANT_ADMIN'), logActivity('CREATE','AgentCommission'), asyncHandler(async (req, res) => {
  const { studentId, agentId } = req.body; const student = await prisma.student.findFirst({ where: { id: studentId, tenantId: req.tenantId, sourceAgentId: agentId, deletedAt: null } }); const agent = await prisma.agent.findFirst({ where: { id: agentId, tenantId: req.tenantId } });
  if (!student || !agent) throw { statusCode: 400, message: 'Student and source agent do not match' };
  const access = require('../../security/access');
  if (req.body.applicationId) { const app = await access.application(req.user, req.tenantId, req.body.applicationId); if (app.studentId !== student.id || (req.body.universityId && app.universityId !== req.body.universityId)) access.fail('Application relationships do not match',400); }
  if (req.body.universityId) await access.university(req.user,req.tenantId,req.body.universityId);
  const { parseMoney, decimal } = require('../payments/studentPayment.service');
  const row = await prisma.agentCommission.create({ data: { tenantId: req.tenantId, studentId, agentId, universityId: req.body.universityId || null, applicationId: req.body.applicationId || null, commissionType: req.body.commissionType || 'CLAIMABLE', currency: req.body.currency || 'MYR', grossCommission: decimal(parseMoney(req.body.grossCommission || 0, 'grossCommission', true)), agentCommission: decimal(parseMoney(req.body.agentCommission || 0, 'agentCommission', true)), tenantCommission: decimal(parseMoney(req.body.tenantCommission || 0, 'tenantCommission', true)), bonusAmount: decimal(parseMoney(req.body.bonusAmount || 0, 'bonusAmount', true)), eligibilityMilestone: req.body.eligibilityMilestone || null, status: 'PENDING', calculationSnapshot: { basis: 'MANUAL_APPROVED_ENTITLEMENT', ruleVersion: 1, amount: String(req.body.agentCommission || 0), currency: req.body.currency || 'MYR' }, attributionSnapshot: { agentId, sourceType: student.sourceType, assignedStaffId: student.assignedStaffId }, internalNotes: req.body.internalNotes || null, createdByUserId: req.user.id } }); return ApiResponse.created(res, row);
}));
router.patch('/:id/status',authorize('TENANT_ADMIN','SUPER_ADMIN'),asyncHandler(async(req,res)=>ApiResponse.success(res,await require('../finance/entitlements').change(req.user,req.tenantId,req.params.id,{...req.body,recipientType:'AGENT'}))));
module.exports = router;
module.exports.maskName = maskName;
