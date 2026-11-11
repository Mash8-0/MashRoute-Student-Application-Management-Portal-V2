const express = require('express');
const multer = require('../../middleware/multipart');
const ApiResponse = require('../../utils/apiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth.middleware');
const { tenantContext } = require('../../middleware/tenant.middleware');
const service = require('./emgsPayment.service');

const router = express.Router();
const upload = multer({ dest: 'uploads/temp', limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (_req, file, cb) => cb(null, ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) });
router.use(authenticate, tenantContext, authorize('SUPER_ADMIN', 'TENANT_ADMIN', 'STAFF', 'REGISTERED_AGENT'));

const access = require('../../security/access');
access.resourceParam(router, 'applicationId', 'application');
router.param('id', async (req, res, next, id) => {
 try { const model = req.path.startsWith('/accounts/') ? 'paymentDestinationAccount' : req.path.startsWith('/fees/') ? 'emgsFeeItem' : 'emgsPaymentTransaction'; const row = await require('../../config/database')[model].findFirst({ where: { id, ...access.tenantScope(req.user, req.tenantId) } }); if (!row) access.fail(); if (row.applicationId) await access.application(req.user, req.tenantId, row.applicationId); else if (!access.admin(req.user)) access.fail('Finance administrator required',403); next(); } catch (err) { next(err); }
});

router.get('/accounts', asyncHandler(async (req, res) => ApiResponse.success(res, await service.listAccounts(req.tenantId, req.query))));
router.post('/accounts', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.created(res, await service.createAccount(req.tenantId, req.user.id, req.body), 'Payment account created')));
router.get('/accounts/:id/reveal', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.revealAccount(req.params.id, req.tenantId))));
router.patch('/accounts/:id', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.updateAccount(req.params.id, req.tenantId, req.user.id, req.body), 'Payment account updated')));
router.delete('/accounts/:id', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.archiveAccount(req.params.id, req.tenantId, req.user.id), 'Payment account archived')));
router.get('/applications/:applicationId', asyncHandler(async (req, res) => ApiResponse.success(res, await service.summary(req.params.applicationId, req.tenantId, ['SUPER_ADMIN', 'TENANT_ADMIN'].includes(req.user.role)))));
router.post('/applications/:applicationId/setup', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.created(res, await service.setup(req.params.applicationId, req.tenantId, req.user.id, req.body), 'EMGS payment opened')));
router.patch('/fees/:id', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.amendFee(req.params.id, req.tenantId, req.user.id, req.body), 'EMGS fee amended')));
router.post('/applications/:applicationId/postpone', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.postpone(req.params.applicationId, req.tenantId, req.user.id), 'EMGS setup postponed')));
router.post('/applications/:applicationId/not-required', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.markNotRequired(req.params.applicationId, req.tenantId, req.user.id, req.body), 'EMGS marked not required')));
router.post('/applications/:applicationId/proofs', upload.single('file'), asyncHandler(async (req, res) => ApiResponse.created(res, await service.submitProof(req.params.applicationId, req.tenantId, req.user.id, req.body, req.file), 'Payment proof submitted')));
router.post('/transactions/:id/review', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.startReview(req.params.id, req.tenantId, req.user.id), 'Payment proof under review')));
router.post('/transactions/:id/verify', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.verify(req.params.id, req.tenantId, req.user.id, req.body), 'Payment verified and receipt created')));
router.post('/transactions/:id/reject', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.reject(req.params.id, req.tenantId, req.user.id, req.body), req.body.requestNewProof ? 'New proof requested' : 'Payment rejected')));
router.post('/transactions/:id/reverse', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.reverse(req.params.id, req.tenantId, req.user.id, req.body), 'Payment reversal recorded')));

router.get('/fees/:id/instructions',asyncHandler(async(req,res)=>{const db=require('../../config/database');const fee=await db.emgsFeeItem.findFirst({where:{id:req.params.id,tenantId:req.tenantId}});if(!fee)access.fail();await access.application(req.user,req.tenantId,fee.applicationId);const {protectedAccountNumber,...snapshot}=fee.destinationSnapshot;await db.financialAuditLog.create({data:{tenantId:req.tenantId,actorId:req.user.id,entityType:'PAYMENT_INSTRUCTIONS',entityId:fee.id,action:'VIEWED'}});res.set('Cache-Control','private, no-store');return ApiResponse.success(res,{...snapshot,accountNumber:require('./emgsPayment.service').revealAccountNumber(protectedAccountNumber),currency:fee.currency});}));
module.exports = router;
