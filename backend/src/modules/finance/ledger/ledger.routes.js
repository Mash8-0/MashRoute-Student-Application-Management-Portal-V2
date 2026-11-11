const router = require('express').Router();
const wrap = require('../../../utils/asyncHandler'),
  Api = require('../../../utils/apiResponse');
const C = require('./core'),
  reports = require('./reports');
router.get('/permissions', wrap(async (req, res) =>
  Api.success(res, await require('./controls').permissions(req.user, req.tenantId, C.prisma))));
router.use(async (req, _res, next) => {
  try {
    await require('./controls').authorize(req.user, req.tenantId, 'READ', C.prisma);
    next();
  } catch (err) {
    next(err);
  }
});
router.get(
  '/workspace',
  wrap(async (req, res) => {
    const data = await reports.workspace(req.user, req.tenantId);
    data.applications = await C.prisma.application.findMany({
      where: { tenantId: req.tenantId, deletedAt: null },
      select: {
        id: true,
        referenceNo: true,
        universityId: true,
        program: true,
      },
      });
    data.universities = await C.prisma.university.findMany({
      where: {
        OR: [
          { tenantId: req.tenantId },
          { tenantId: null, assignedTenants: { some: { id: req.tenantId } } },
        ],
      },
      select: { id: true, name: true },
      });
    data.staff = C.access.admin(req.user) ? await C.prisma.user.findMany({
      where: { tenantId: req.tenantId, role: 'STAFF', isActive: true, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, email: true },
    }) : [];
    Api.success(res, data);
  }),
);
router.get(
  '/report',
  wrap(async (req, res) =>
    Api.success(res, await reports.report(req.user, req.tenantId, req.query)),
  ),
);
router.get(
  '/report.csv',
  wrap(async (req, res) => {
    const data = await reports.report(req.user, req.tenantId, req.query);
    res.set('Cache-Control', 'private, no-store');
    res
      .type('text/csv')
      .attachment('company-finance.csv')
      .send(
        reports.csv(
          data.currencies,
          Object.keys(data.currencies[0] || { currency: '' }),
        ),
      );
  }),
);
router.get(
  '/report.pdf',
  wrap(async (req, res) => {
    const data = await reports.report(req.user, req.tenantId, req.query),
      tenant = await C.prisma.tenant.findUnique({
        where: { id: req.tenantId },
      });
    const rows = data.currencies.flatMap((bucket) =>
      Object.entries(bucket)
        .filter(([k]) => k !== 'currency')
        .map(([key, value]) => ({
          description: `${key.replace(/([A-Z])/g, ' $1')} (${bucket.currency})`,
          quantity: 1,
          unitPrice: value,
          amount: value,
        })),
    );
    const path =
      await require('../../../services/invoicePdf').generateInvoicePdf({
        invoice: {
          id: 'report',
          invoiceNo: `FINANCE-${req.query.currency || 'SEPARATE-CURRENCIES'}`,
          invoiceType: 'REPORT',
          status: 'ISSUED',
          currency: req.query.currency || 'MYR',
          issueDate: data.to,
          notes: data.basis,
          items: rows,
          subtotal: '0',
          grandTotal: '0',
        },
        tenant,
      });
    try {
      res
        .set('Cache-Control', 'private, no-store')
        .type('application/pdf')
        .attachment('company-finance.pdf')
        .send(require('node:fs').readFileSync(path));
    } finally {
      require('node:fs').rmSync(path, { force: true });
    }
  }),
);
router.get(
  '/operations/:key',
  wrap(async (req, res) => {
    const row = await C.prisma.financeOperation.findUnique({
      where: { tenantId_key: { tenantId: req.tenantId, key: req.params.key } },
    });
    if (!row) return Api.error(res, 'Operation not committed', 404);
    Api.success(res, {
      status: 'COMMITTED',
      kind: row.kind,
      result: row.result,
    });
  }),
);
router.post(
  '/actions/:kind',
  wrap(async (req, res) =>
    Api.created(
      res,
      await require('./commands').execute(
        req.user,
        req.tenantId,
        req.get('Idempotency-Key'),
        req.params.kind,
        req.body,
      ),
    ),
  ),
);
router.get(
  '/journals/:id',
  wrap(async (req, res) => {
    const row = await C.prisma.financeJournal.findFirst({
      where: { id: req.params.id, tenantId: req.tenantId },
      include: { lines: true },
    });
    if (!row) C.fail();
    Api.success(res, row);
  }),
);
module.exports = router;
