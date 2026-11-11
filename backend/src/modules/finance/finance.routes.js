const router = require("express").Router();
const { authenticate } = require("../../middleware/auth.middleware");
const { tenantContext } = require("../../middleware/tenant.middleware");
const wrap = require("../../utils/asyncHandler");
const Api = require("../../utils/apiResponse");
const service = require("./finance.service");
const prisma = require("../../config/database");
const access = require("../../security/access");
router.use(authenticate, tenantContext);
router.use('/ledger',require('./ledger/ledger.routes'));
router.get(
  "/overview",
  wrap(async (req, res) =>
    Api.success(res, await service.overview(req.user, req.tenantId)),
  ),
);
router.get(
  "/mine",
  wrap(async (req, res) =>
    Api.success(res, await service.earnings(req.user, req.tenantId, req.query)),
  ),
);
router.get(
  "/movements",
  wrap(async (req, res) => {
    if (!access.admin(req.user))
      access.fail("Finance administrator required", 403);
    return Api.success(
      res,
      await prisma.financeMovement.findMany({
        where: { tenantId: req.tenantId },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    );
  }),
);
router.post(
  "/movements",
  wrap(async (req, res) =>
    Api.created(res, await service.movement(req.user, req.tenantId, req.body)),
  ),
);
const evidenceUpload = require("../../middleware/multipart")({
  dest: "uploads/temp",
  limits: { fileSize: 10 * 1024 * 1024 },
});
router.post(
  "/evidence",
  async (req, res, next) => {
    try {
      await require('./ledger/controls').evidenceAccess(req.user, req.tenantId, true, prisma);
      next();
    } catch (err) { next(err); }
  },
  evidenceUpload.single("file"),
  wrap(async (req, res) => {
    if (!req.file) access.fail('Choose an evidence file', 400);
    const stored = await require("../../services/driveUpload").uploadToDrive(
      req.file,
      "finance-evidence",
      { tenantId: req.tenantId },
    );
    return Api.created(
      res,
      await prisma.financeEvidence.create({
        data: {
          tenantId: req.tenantId,
          fileUrl: stored.fileUrl,
          mimeType: req.file.mimetype,
          originalName: req.file.originalname,
          uploadedById: req.user.id,
        },
      }),
    );
  }),
);
router.get(
  "/evidence/:id",
  wrap(async (req, res) => {
    await require('./ledger/controls').evidenceAccess(req.user, req.tenantId, false, prisma);
    const row = await prisma.financeEvidence.findFirst({
      where: { id: req.params.id, tenantId: req.tenantId },
    });
    if (!row) access.fail();
    res.set("Cache-Control", "private, no-store");
    res
      .type(row.mimeType)
      .attachment(row.originalName)
      .send(await require("../../security/privateFiles").readStoredFile(row));
  }),
);
const entitlements = require("./entitlements");
router.get(
  "/rules",
  wrap(async (req, res) =>
    Api.success(res, await entitlements.rules(req.user, req.tenantId)),
  ),
);
router.post(
  "/rules",
  wrap(async (req, res) =>
    Api.created(
      res,
      await entitlements.createRule(req.user, req.tenantId, req.body),
    ),
  ),
);
router.get(
  "/entitlements",
  wrap(async (req, res) =>
    Api.success(res, await entitlements.list(req.user, req.tenantId)),
  ),
);
router.post(
  "/entitlements",
  wrap(async (req, res) =>
    Api.created(
      res,
      await entitlements.create(req.user, req.tenantId, req.body),
    ),
  ),
);
router.patch(
  "/entitlements/:id",
  wrap(async (req, res) =>
    Api.success(
      res,
      await entitlements.change(
        req.user,
        req.tenantId,
        req.params.id,
        req.body,
      ),
    ),
  ),
);
module.exports = router;
