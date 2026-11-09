const express = require('express');
const router = express.Router();

router.use('/integrations', require('../modules/integrations/integration.routes'));
router.use('/files', require('../security/file.routes'));
router.use('/communications', require('../modules/communications/communications.routes'));
router.use('/finance', require('../modules/finance/finance.routes'));
router.use('/workspace', require('../modules/workspace/workspace.routes'));
router.use('/auth', require('../modules/auth/auth.routes'));
router.use('/offer-letter', require('../modules/applications/offerLetterPublic.routes'));
router.use('/register-company', require('../modules/registration/registration.routes'));
router.use('/register', require('../modules/registration/registration.routes'));
// Drive OAuth setup is operator-only; never expose refresh-token exchange publicly.
router.use('/tenants', require('../modules/tenants/tenant.routes'));
router.use('/users', require('../modules/users/user.routes'));
router.use('/students', require('../modules/students/student.routes'));
router.use('/applications', require('../modules/applications/application.routes'));
router.use('/applications/:applicationId/loe', require('../modules/loe/loe.routes'));
router.use('/documents', require('../modules/documents/document.routes'));
router.use('/invoices', require('../modules/invoices/invoice.routes'));
router.use('/payments', require('../modules/payments/payment.routes'));
router.use('/emgs-payments', require('../modules/payments/emgsPayment.routes'));
router.use('/student-payments', require('../modules/payments/studentPayment.routes'));
router.use('/revenue', require('../modules/revenue/revenue.routes'));
router.use('/extraction', require('../modules/ai-extraction/extraction.routes'));
router.use('/universities', require('../modules/universities/university.routes'));
router.use('/whatsapp', require('../modules/whatsapp/whatsapp.routes'));
router.use('/analytics', require('../modules/analytics/analytics.routes'));
router.use('/admin', require('../modules/admin/admin.routes'));
router.use('/agents', require('../modules/agents/agent.routes'));
router.use('/agent-commissions', require('../modules/commissions/commission.routes'));
router.use('/intakes', require('../modules/intakes/intake.routes'));

module.exports = router;
