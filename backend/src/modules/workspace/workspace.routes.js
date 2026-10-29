const router = require("express").Router();
const { authenticate, authorize } = require("../../middleware/auth.middleware");
const { tenantContext } = require("../../middleware/tenant.middleware");
const asyncHandler = require("../../utils/asyncHandler");
const ApiResponse = require("../../utils/apiResponse");
const prisma = require("../../config/database");
const service = require("./workspace.service");
router.use(authenticate, tenantContext);
const endpoint = (handler) =>
  asyncHandler(async (req, res) =>
    ApiResponse.success(res, await handler(req)),
  );
router.get(
  "/students/:id",
  endpoint((req) =>
    service.getWorkspace(req.user, req.tenantId, req.params.id),
  ),
);
router.post(
  "/students/:id/qualifications",
  endpoint((req) =>
    service.saveEducation(
      req.user,
      req.tenantId,
      req.params.id,
      "qualifications",
      req.body,
    ),
  ),
);
router.post(
  "/students/:id/english",
  endpoint((req) =>
    service.saveEducation(
      req.user,
      req.tenantId,
      req.params.id,
      "english",
      req.body,
    ),
  ),
);
router.get(
  "/requirement-options",
  endpoint(() => ({
    profileFields: require("./rules").PROFILE_FIELDS,
    documentTypes: Object.keys(require("@prisma/client").DocumentType),
  })),
);
router.get(
  "/requirements/:universityId",
  endpoint((req) =>
    service.requirements(
      req.user,
      req.tenantId,
      req.params.universityId,
      req.query,
    ),
  ),
);
router.post(
  "/requirements",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  endpoint((req) =>
    service.createRequirements(req.user, req.tenantId, req.body),
  ),
);
router.get(
  "/applications/:id",
  endpoint(async (req) => {
    const result = await service.applicationContext(
      req.user,
      req.tenantId,
      req.params.id,
    );
    const versions = await prisma.submissionVersion.findMany({
      where: {
        applicationId: result.application.id,
        tenantId: result.application.tenantId,
      },
      orderBy: { version: "desc" },
    });
    return { ...result, versions };
  }),
);
router.put(
  "/applications/:id/selections",
  endpoint((req) =>
    service.selectRecords(req.user, req.tenantId, req.params.id, req.body),
  ),
);
router.post(
  "/applications/:id/stage",
  endpoint((req) =>
    service.transition(req.user, req.tenantId, req.params.id, req.body),
  ),
);
router.post(
  "/applications/:id/reviews",
  endpoint((req) =>
    service.reviewDocument(req.user, req.tenantId, req.params.id, req.body),
  ),
);
router.get(
  "/applications/:id/pack",
  asyncHandler(async (req, res) => {
    const context = await service.applicationContext(
      req.user,
      req.tenantId,
      req.params.id,
    );
    const {
      applicationPack,
      submissionSnapshot,
    } = require("./applicationPack");
    const bytes = await applicationPack(
      {
        ...submissionSnapshot(context),
        exportedAt: new Date(),
        notice: "Export does not record university submission.",
      },
      context.documents,
    );
    res
      .set("Cache-Control", "private, no-store")
      .type("application/zip")
      .attachment(`${context.application.referenceNo}.zip`)
      .send(bytes);
  }),
);
router.get(
  "/applications/:id/versions/:version/pack",
  asyncHandler(async (req, res) => {
    const app = await require("../../security/access").application(
      req.user,
      req.tenantId,
      req.params.id,
    );
    const version = await prisma.submissionVersion.findFirst({
      where: {
        applicationId: app.id,
        tenantId: app.tenantId,
        version: Number(req.params.version),
      },
    });
    if (!version)
      throw { statusCode: 404, message: "Submission version not found" };
    const bytes = await require("./applicationPack").applicationPack(
      version,
      version.snapshot.documents || [],
    );
    res
      .set("Cache-Control", "private, no-store")
      .type("application/zip")
      .attachment(`${app.referenceNo}-v${version.version}.zip`)
      .send(bytes);
  }),
);
router.post(
  "/applications/:id/emgs-submission",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  endpoint(async (req) => {
    const access = require("../../security/access");
    const app = await access.application(req.user, req.tenantId, req.params.id);
    const doc = await access.document(
      req.user,
      req.tenantId,
      req.body.evidenceDocumentId,
    );
    if (
      doc.applicationId !== app.id ||
      !String(req.body.reference || "").trim() ||
      !String(req.body.source || "").trim()
    )
      access.fail(
        "Application evidence, actual reference and submission channel are required",
        400,
      );
    const submittedAt = new Date(req.body.submittedAt);
    if (Number.isNaN(submittedAt.getTime()) || submittedAt > new Date())
      access.fail("Actual submission date required", 400);
    if (app.emgsSubmission)
      access.fail("Submission already recorded; preserve its history", 409);
    const tenant = await prisma.tenant.findUnique({
      where: { id: app.tenantId },
    });
    const timing = (await require("./operationsPolicy")(app)).emgsPaymentTiming;
    if (
      timing === "BEFORE_SUBMISSION" &&
      !["FULLY_PAID", "OVERPAID", "NOT_REQUIRED"].includes(
        app.emgsPaymentStatus,
      )
    )
      access.fail(
        "Verify EMGS fees or record an authorized payment exception first",
        422,
      );
    if (
      !["FULL_OFFER_ISSUED", "OFFER_ACCEPTED"].includes(app.admissionStage) &&
      !["OFFER_LETTER_ISSUED", "EMGS_PROCESSING", "COMPLETED"].includes(
        app.status,
      )
    )
      access.fail("Record the university offer first", 422);
    return require("../communications/events").atomicApplicationUpdate({
      where: {
        id: app.id,
        emgsSubmission: { equals: require("@prisma/client").Prisma.DbNull },
      },
      data: {
        emgsSubmission: {
          reference: req.body.reference,
          source: req.body.source,
          evidenceDocumentId: doc.id,
          submittedAt: submittedAt.toISOString(),
          recordedById: req.user.id,
          recordedAt: new Date().toISOString(),
          paymentPolicy: timing,
        },
        status: "EMGS_PROCESSING",
      },
      auditContext: {
        actorId: req.user.id,
        action: "EMGS_SUBMISSION_RECORDED",
        evidenceDocumentId: doc.id,
        reference: req.body.reference,
      },
    });
  }),
);
router.post(
  "/applications/:id/registration",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  endpoint(async (req) => {
    const access = require("../../security/access");
    const app = await access.application(req.user, req.tenantId, req.params.id);
    const doc = await access.document(
      req.user,
      req.tenantId,
      req.body.evidenceDocumentId,
    );
    if (
      doc.applicationId !== app.id ||
      !String(req.body.reference || "").trim() ||
      app.postEvalStatus !== "ARRIVAL_COMPLETED"
    )
      access.fail(
        "Confirm arrival, university registration reference and application evidence first",
        422,
      );
    return require("../communications/events").atomicApplicationUpdate({
      where: { id: app.id },
      data: {
        registrationRecord: {
          reference: req.body.reference,
          evidenceDocumentId: doc.id,
          recordedById: req.user.id,
          recordedAt: new Date().toISOString(),
        },
      },
      auditContext: {
        actorId: req.user.id,
        action: "REGISTRATION_CONFIRMED",
        reference: req.body.reference,
        evidenceDocumentId: doc.id,
      },
    });
  }),
);
router.get(
  "/tasks",
  endpoint((req) => service.listTasks(req.user, req.tenantId, req.query)),
);
router.post(
  "/tasks",
  endpoint((req) => service.saveTask(req.user, req.tenantId, req.body)),
);
router.patch(
  "/tasks/:id",
  endpoint((req) =>
    service.saveTask(req.user, req.tenantId, req.body, req.params.id),
  ),
);
router.get(
  "/staff",
  endpoint((req) =>
    prisma.user.findMany({
      where: {
        tenantId: req.tenantId,
        isActive: true,
        deletedAt: null,
        role: { in: ["STAFF", "TENANT_ADMIN"] },
        ...(req.query.search
          ? {
              OR: [
                {
                  firstName: {
                    contains: req.query.search,
                    mode: "insensitive",
                  },
                },
                {
                  lastName: { contains: req.query.search, mode: "insensitive" },
                },
              ],
            }
          : {}),
      },
      select: { id: true, firstName: true, lastName: true },
      take: 50,
    }),
  ),
);
for (const kind of ["qualifications", "english"])
  router.delete(
    `/students/:id/${kind}/:recordId`,
    endpoint((req) =>
      require("../students/records.service").archive(
        req.user,
        req.tenantId,
        req.params.id,
        kind,
        req.params.recordId,
        req.body.version,
      ),
    ),
  );
module.exports = router;
