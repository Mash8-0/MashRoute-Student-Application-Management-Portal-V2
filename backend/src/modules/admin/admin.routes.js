const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth.middleware');
const wrap = require('../../utils/asyncHandler');
const Api = require('../../utils/apiResponse');
router.use(authenticate, authorize('SUPER_ADMIN'));
router.post('/test-email', wrap(async (req,res) => Api.success(res, await require('../integrations/integration.routes').testSend(req.user, req.user.tenantId, req.body))));
module.exports = router;
