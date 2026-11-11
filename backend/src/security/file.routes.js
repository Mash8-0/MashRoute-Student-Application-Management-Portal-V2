const router = require("express").Router();
const prisma = require("../config/database");
const access = require("./access");
const { authenticate } = require("../middleware/auth.middleware");
const { tenantContext } = require("../middleware/tenant.middleware");
const asyncHandler = require("../utils/asyncHandler");
const { readStoredFile } = require("./privateFiles");
router.use(authenticate, tenantContext);
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const value = req.query.url;
    if (typeof value !== "string" || value.length > 2000)
      access.fail("Invalid file reference", 400);
    const scope = access.tenantScope(req.user, req.tenantId);
    let row = await prisma.document.findFirst({
      where: {
        ...scope,
        OR: [{ fileUrl: value }, { driveViewLink: value }],
        deletedAt: null,
      },
    });
    if (row) await access.document(req.user, row.tenantId, row.id);
    if (!row) {
      for (const [model, fields] of [
        [
          "application",
          [
            "offerLetterUrl",
            "paymentProofUrl",
            "evisaUrl",
            "emgsApprovalUrl",
            "evalApprovalUrl",
            "flightTicketUrl",
            "tuitionProofUrl",
            "mdacProofUrl",
          ],
        ],
        ["emgsPaymentTransaction", ["proofFileUrl"]],
        ["paymentSectionTransaction", ["proofFileUrl"]],
        ["invoice", ["pdfUrl"]],
        ["lOE", ["fileUrl", "uploadedFileUrl"]],
      ]) {
        const item = await prisma[model].findFirst({
          where: { ...scope, OR: fields.map((field) => ({ [field]: value })) },
        });
        if (!item) continue;
        if (model === "application" || item.applicationId)
          await access.application(
            req.user,
            item.tenantId,
            model === "application" ? item.id : item.applicationId,
          );
        else await access.student(req.user, item.tenantId, item.studentId);
        row = {
          tenantId: item.tenantId,
          fileUrl: value,
          originalName: "document",
          mimeType: "application/octet-stream",
        };
        break;
      }
    }
    if (!row) {
      const commission = await prisma.agentCommission.findFirst({
        where: {
          ...scope,
          agentInvoiceUrl: value,
          ...(!access.admin(req.user)
            ? { agent: { linkedUserId: req.user.id, status: "ACTIVE" } }
            : {}),
        },
      });
      if (commission)
        row = {
          tenantId: commission.tenantId,
          fileUrl: value,
          originalName: "commission-invoice.pdf",
          mimeType: "application/pdf",
        };
    }
    if (!row) {
      const tenant = await prisma.tenant.findFirst({
        where: {
          ...(req.user.role === 'SUPER_ADMIN' && !req.tenantId ? {} : { id: req.tenantId }),
          OR: [{ logo: value }, ...(access.admin(req.user) ? [{ verificationDocUrl: value }] : [])],
        },
      });
      if (tenant) row = { fileUrl: value, tenantId: tenant.id };
    }
    if (!row) {
      const uni = await prisma.university.findFirst({
        where: {
          logo: value,
          isActive: true,
          OR: [
            { tenantId: req.tenantId },
            { tenantId: null, assignedTenants: { some: { id: req.tenantId } } },
          ],
        },
      });
      if (uni) row = { fileUrl: value, tenantId: uni.tenantId || req.tenantId };
    }
    if (!row) access.fail();
    const bytes = await readStoredFile(row);
    res.set("Cache-Control", "private, no-store");
    res.set("X-Content-Type-Options", "nosniff");
    if (bytes.subarray(0, 5).toString() === "%PDF-")
      row.mimeType = "application/pdf";
    res
      .type(row.mimeType || "application/octet-stream")
      .attachment(row.originalName || "document")
      .send(bytes);
  }),
);
module.exports = router;
