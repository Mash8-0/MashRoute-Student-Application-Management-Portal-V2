const express = require("express");
const multer = require("../../middleware/multipart");
const path = require("path");
const router = express.Router();
const controller = require("./document.controller");
const { authenticate, authorize } = require("../../middleware/auth.middleware");
const { tenantContext } = require("../../middleware/tenant.middleware");

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/temp"),
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowed = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      {
        statusCode: 400,
        field: "file",
        message: "Invalid file type. Allowed: PDF, JPEG, PNG, WEBP, DOC, DOCX",
      },
      false,
    );
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: Math.min(
      parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024,
      25 * 1024 * 1024,
    ),
  },
});

router.use(
  authenticate,
  tenantContext,
  authorize("SUPER_ADMIN", "TENANT_ADMIN", "STAFF", "REGISTERED_AGENT"),
);

const access = require("../../security/access");
access.resourceParam(router, "id", "document");
access.resourceParam(router, "studentId", "student");
access.resourceParam(router, "applicationId", "application");

router.use((req, res, next) => {
  res.on("finish", () => {
    if (req.file?.path)
      require("fs")
        .promises.unlink(req.file.path)
        .catch(() => {});
  });
  next();
});

// Per-student document routes
router.get("/student/:studentId", controller.listDocuments);
// Per-application document routes
router.get("/application/:applicationId", controller.listByApplication);
router.post(
  "/upload",
  upload.single("file"),
  access.relationships,
  controller.uploadDocument,
);
router.get(
  "/:id/download",
  require("../../utils/asyncHandler")(async (req, res) => {
    const row = await access.document(req.user, req.tenantId, req.params.id);
    res.set("Cache-Control", "private, no-store");
    res
      .type(row.mimeType || "application/octet-stream")
      .attachment(row.originalName)
      .send(await require("../../security/privateFiles").readStoredFile(row));
  }),
);
router.get("/:id", controller.getDocument);
router.patch(
  "/:id/status",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  controller.updateDocumentStatus,
);
router.patch(
  "/:id/verify",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  controller.verifyDocument,
);
router.patch(
  "/:id/reject",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  controller.rejectDocument,
);
router.put("/:id/replace", upload.single("file"), controller.replaceDocument);
router.delete("/:id", controller.deleteDocument);

module.exports = router;
