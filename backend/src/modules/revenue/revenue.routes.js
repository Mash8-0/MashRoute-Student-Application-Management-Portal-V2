const express = require('express');
const router = express.Router();
const service = require('./revenue.service');
const queries = require('./revenue.queries');
const ApiResponse = require('../../utils/apiResponse');
const asyncHandler = require('../../utils/asyncHandler');
const { authenticate, authorize } = require('../../middleware/auth.middleware');
const { tenantContext } = require('../../middleware/tenant.middleware');
const { logActivity } = require('../../middleware/activityLog.middleware');

router.use(authenticate, tenantContext, authorize('TENANT_ADMIN', 'SUPER_ADMIN'));
router.use((req, res, next) => { if (req.method === 'GET' && !req.query.currency) req.query.currency = 'MYR'; next(); });

router.get('/summary', asyncHandler(async (req, res) => ApiResponse.success(res, await queries.getSummary(req.tenantId, req.user, req.query))));
router.get('/trend', asyncHandler(async (req, res) => ApiResponse.success(res, await queries.getTrend(req.tenantId, req.user, req.query))));
router.get('/by-university', asyncHandler(async (req, res) => ApiResponse.success(res, await queries.getByUniversity(req.tenantId, req.user, req.query))));
router.get('/by-earner', asyncHandler(async (req, res) => ApiResponse.success(res, await queries.getByEarner(req.tenantId, req.user, req.query))));
router.get('/earner/:type/:id', asyncHandler(async (req, res) => ApiResponse.success(res, await queries.getEarnerProfile(req.tenantId, req.user, req.params.type, req.params.id, req.query))));

router.get('/entries', asyncHandler(async (req, res) => {
  const result = await queries.listEntries(req.tenantId, req.user, req.query);
  return ApiResponse.paginated(res, result.rows, { page: result.page, limit: result.limit, total: result.total, totalPages: result.totalPages });
}));
router.get('/entries/:id', asyncHandler(async (req, res) => ApiResponse.success(res, await queries.getEntryDetail(req.tenantId, req.user, req.params.id))));

router.get('/unrecorded', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await queries.listUnrecordedTransactions(req.tenantId))));

router.get('/preview/:sourceType/:sourceId', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), asyncHandler(async (req, res) => ApiResponse.success(res, await service.previewRevenue(req.tenantId, req.params.sourceType, req.params.sourceId, req.query))));

router.post('/confirm/payment/:id', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), logActivity('MARK_PAID_WITH_REVENUE', 'Payment'), asyncHandler(async (req, res) => {
  const result = await service.confirmPayment(req.tenantId, req.user.id, req.user.role, req.params.id, req.body);
  return ApiResponse.success(res, result, 'Payment marked paid and revenue recorded');
}));
router.post('/confirm/emgs/:id', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), logActivity('VERIFY_WITH_REVENUE', 'EmgsPaymentTransaction'), asyncHandler(async (req, res) => {
  const result = await service.confirmEmgsTransaction(req.tenantId, req.user.id, req.user.role, req.params.id, req.body);
  return ApiResponse.success(res, result, 'Payment verified and revenue recorded');
}));
router.post('/confirm/section/:id', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), logActivity('VERIFY_WITH_REVENUE', 'PaymentSectionTransaction'), asyncHandler(async (req, res) => {
  const result = await service.confirmSectionTransaction(req.tenantId, req.user.id, req.user.role, req.params.id, req.body);
  return ApiResponse.success(res, result, 'Payment verified and revenue recorded');
}));

router.post('/entries/:sourceType/:sourceId', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), logActivity('RECORD_REVENUE', 'RevenueEntry'), asyncHandler(async (req, res) => {
  const result = await service.recordRevenueForSource(req.tenantId, req.user.id, req.user.role, req.params.sourceType, req.params.sourceId, req.body);
  return ApiResponse.success(res, result, 'Revenue recorded');
}));

router.patch('/entries/:id/adjust', authorize('TENANT_ADMIN', 'SUPER_ADMIN'), logActivity('ADJUST_REVENUE', 'RevenueEntry'), asyncHandler(async (req, res) => {
  const result = await service.adjustEntry(req.tenantId, req.user.id, req.user.role, req.params.id, req.body);
  return ApiResponse.success(res, result, 'Revenue adjusted');
}));

module.exports = router;
