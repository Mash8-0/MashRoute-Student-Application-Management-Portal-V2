const router = require("express").Router();
const prisma = require("../../config/database");
const access = require("../../security/access");
const { authenticate, authorize } = require("../../middleware/auth.middleware");
const { tenantContext } = require("../../middleware/tenant.middleware");
const wrap = require("../../utils/asyncHandler");
const Api = require("../../utils/apiResponse");
router.use(authenticate, tenantContext);
router.get(
  "/history",
  wrap(async (req, res) =>
    Api.success(
      res,
      await prisma.notificationDelivery.findMany({
        where: {
          ...access.tenantScope(req.user, req.tenantId),
          ...(!access.admin(req.user) ? { recipientId: req.user.id } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ),
  ),
);
router.get(
  "/consent",
  wrap(async (req, res) =>
    Api.success(
      res,
      await prisma.communicationConsent.findMany({
        where: { tenantId: req.tenantId, recipientId: req.user.id },
      }),
    ),
  ),
);
router.put(
  "/consent",
  wrap(async (req, res) => {
    const channel = req.body.channel;
    if (!["WHATSAPP", "EMAIL"].includes(channel))
      access.fail("Invalid channel", 400);
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    const address = channel === "WHATSAPP" ? user.phone : user.email;
    if (!address) access.fail("Set your contact address first", 400);
    const key = { tenantId: req.tenantId, recipientId: user.id, channel };
    const optOut = !!req.body.optOut;
    const record = await prisma.communicationConsent.upsert({
      where: { tenantId_recipientId_channel: key },
      create: {
        ...key,
        recipientType: "USER",
        address,
        categories: ["APPLICATION_UPDATES"],
        consentAt: new Date(),
        source: "AUTHENTICATED_PREFERENCE",
        recordedById: user.id,
        optedOutAt: optOut ? new Date() : null,
      },
      update: {
        address,
        categories: ["APPLICATION_UPDATES"],
        consentAt: new Date(),
        source: "AUTHENTICATED_PREFERENCE",
        optedOutAt: optOut ? new Date() : null,
      },
    });
    return Api.success(res, record);
  }),
);
router.get(
  "/students/:id",
  wrap(async (req, res) => {
    const student = await access.student(req.user, req.tenantId, req.params.id);
    const applications = await prisma.application.findMany({
      where: {
        tenantId: student.tenantId,
        studentId: student.id,
        deletedAt: null,
        AND: [access.applicationScope(req.user)],
      },
      select: { id: true },
    });
    const events = await prisma.notificationEvent.findMany({
      where: {
        tenantId: student.tenantId,
        applicationId: { in: applications.map((a) => a.id) },
      },
      select: { id: true },
    });
    const [consents, history] = await Promise.all([
      prisma.communicationConsent.findMany({
        where: { tenantId: student.tenantId, recipientId: student.id },
      }),
      prisma.notificationDelivery.findMany({
        where: {
          tenantId: student.tenantId,
          recipientId: student.id,
          eventId: { in: events.map((e) => e.id) },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);
    return Api.success(res, { consents, history });
  }),
);
router.put(
  "/students/:id/consent",
  wrap(async (req, res) => {
    const student = await access.student(req.user, req.tenantId, req.params.id);
    const { channel, optOut, source, evidenceDocumentId } = req.body;
    if (!["WHATSAPP", "EMAIL"].includes(channel))
      access.fail("Invalid channel", 400);
    const address =
      channel === "WHATSAPP"
        ? student.whatsapp || student.phone
        : student.email;
    if (!address) access.fail("Set the student contact address first", 400);
    let consentAt = new Date();
    if (!optOut) {
      const doc = await access.document(
        req.user,
        req.tenantId,
        evidenceDocumentId,
      );
      if (doc.studentId !== student.id || !String(source || "").trim())
        access.fail("Record the source and student consent evidence", 400);
      consentAt = new Date(req.body.consentAt);
      if (Number.isNaN(consentAt.getTime()) || consentAt > new Date())
        access.fail("Actual consent date required", 400);
    }
    const key = {
      tenantId: student.tenantId,
      recipientId: student.id,
      channel,
    };
    const data = {
      recipientType: "STUDENT",
      address,
      categories: ["APPLICATION_UPDATES"],
      consentAt,
      source: optOut
        ? "OPT_OUT"
        : `${String(source).slice(0, 300)}; evidence:${evidenceDocumentId}`,
      recordedById: req.user.id,
      optedOutAt: optOut ? new Date() : null,
    };
    return Api.success(
      res,
      await prisma.communicationConsent.upsert({
        where: { tenantId_recipientId_channel: key },
        create: { ...key, ...data },
        update: data,
      }),
    );
  }),
);
router.get(
  "/settings",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  wrap(async (req, res) =>
    Api.success(
      res,
      (
        await prisma.tenant.findUnique({
          where: { id: req.tenantId },
          select: { settings: true },
        })
      )?.settings || {},
    ),
  ),
);
router.put(
  "/settings",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  wrap(async (req, res) => {
    if (
      ![
        "PORTAL",
        "PORTAL_EMAIL",
        "PORTAL_WHATSAPP",
        "WHATSAPP_EMAIL_FALLBACK",
      ].includes(req.body.notificationMode)
    )
      access.fail("Invalid notification mode", 400);
    const tenant = await prisma.tenant.findUnique({
      where: { id: req.tenantId },
    });
    return Api.success(
      res,
      await prisma.tenant.update({
        where: { id: tenant.id },
        data: {
          settings: {
            ...tenant.settings,
            notificationMode: req.body.notificationMode,
          },
        },
      }),
    );
  }),
);
module.exports = router;
