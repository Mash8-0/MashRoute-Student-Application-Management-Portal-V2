const express = require('express');
const multer = require('../../middleware/multipart');
const ApiResponse = require('../../utils/apiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth.middleware');
const { tenantContext } = require('../../middleware/tenant.middleware');
const service = require('./studentPayment.service');

const router = express.Router();
const upload = multer({ dest: 'uploads/temp', limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (_req, file, cb) => cb(null, ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) });
router.use(authenticate, tenantContext, authorize('SUPER_ADMIN', 'TENANT_ADMIN', 'STAFF', 'REGISTERED_AGENT'));

const access = require('../../security/access');
access.resourceParam(router, 'applicationId', 'application');
access.resourceParam(router, 'sectionId', 'paymentFeeSection');
access.resourceParam(router, 'id', 'paymentSectionTransaction');

router.get('/applications/:applicationId', asyncHandler(async (req, res) => ApiResponse.success(res, await service.summary(req.params.applicationId, req.tenantId))));
router.post('/applications/:applicationId/sections', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.created(res, await service.configure(req.params.applicationId, req.tenantId, req.user.id, req.body), 'Payment section configured')));
router.post('/sections/:sectionId/proofs', upload.single('file'), asyncHandler(async (req, res) => ApiResponse.created(res, await service.submitProof(req.params.sectionId, req.tenantId, req.user.id, req.body, req.file), 'Payment proof submitted')));
router.post('/transactions/:id/review', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.startReview(req.params.id, req.tenantId, req.user.id), 'Payment proof under review')));
router.post('/transactions/:id/cancel-review', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.cancelReview(req.params.id, req.tenantId, req.user.id), 'Payment review cancelled')));
router.post('/transactions/:id/verify', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.verify(req.params.id, req.tenantId, req.user.id, req.body), 'Payment verified and receipt created')));
router.post('/transactions/:id/reject', authorize('SUPER_ADMIN', 'TENANT_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.reject(req.params.id, req.tenantId, req.user.id, req.body), req.body.requestNewProof ? 'New proof requested' : 'Payment rejected')));

router.post('/transactions/:id/reverse', authorize('SUPER_ADMIN','TENANT_ADMIN'), asyncHandler(async (req,res) => ApiResponse.success(res, await service.reverse(req.params.id,req.tenantId,req.user.id,req.body))));
router.get('/sections/:sectionId/instructions',asyncHandler(async(req,res)=>{const db=require('../../config/database');const fee=await db.paymentFeeSection.findFirst({where:{id:req.params.sectionId,tenantId:req.tenantId}});if(!fee)access.fail();await access.application(req.user,req.tenantId,fee.applicationId);const {protectedAccountNumber,...snapshot}=fee.destinationSnapshot;await db.financialAuditLog.create({data:{tenantId:req.tenantId,actorId:req.user.id,entityType:'PAYMENT_INSTRUCTIONS',entityId:fee.id,action:'VIEWED'}});res.set('Cache-Control','private, no-store');return ApiResponse.success(res,{...snapshot,accountNumber:require('./emgsPayment.service').revealAccountNumber(protectedAccountNumber),currency:fee.currency});}));
module.exports = router;
