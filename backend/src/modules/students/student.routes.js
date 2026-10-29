const express = require("express");
const router = express.Router();
const controller = require("./student.controller");
const { authenticate, authorize } = require("../../middleware/auth.middleware");
const { tenantContext } = require("../../middleware/tenant.middleware");
const { logActivity } = require("../../middleware/activityLog.middleware");

router.use(
  authenticate,
  tenantContext,
  authorize("SUPER_ADMIN", "TENANT_ADMIN", "STAFF", "REGISTERED_AGENT"),
);

const endpoint = (handler) =>
  require("../../utils/asyncHandler")(async (req, res) =>
    require("../../utils/apiResponse").success(res, await handler(req)),
  );
router.get(
  "/profile-options",
  endpoint(() => ({
    ...require("./profileRules"),
    maxFileSize: Math.min(
      Number(process.env.MAX_FILE_SIZE) || 10485760,
      25 * 1024 * 1024,
    ),
  })),
);
router.get(
  "/locations",
  endpoint((req) => require("./locations").lookup(req.query)),
);
router.get(
  "/:id/profile-review",
  endpoint((req) =>
    require("./profile.service").review(req.user, req.tenantId, req.params.id),
  ),
);
router.post(
  "/:id/complete",
  endpoint((req) =>
    require("./profile.service").complete(
      req.user,
      req.tenantId,
      req.params.id,
      req.body,
    ),
  ),
);
router.get("/", controller.listStudents);
router.post(
  "/",
  authorize("TENANT_ADMIN", "STAFF", "SUPER_ADMIN", "REGISTERED_AGENT"),
  logActivity("CREATE", "Student"),
  controller.createStudent,
);
router.get(
  "/deleted",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  controller.listDeletedStudents,
);
router.patch(
  "/:id/restore",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  logActivity("RESTORE", "Student"),
  controller.restoreStudent,
);
router.delete(
  "/:id/permanent",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  logActivity("PERMANENT_DELETE", "Student"),
  controller.permanentlyDeleteStudent,
);
router.get("/:id", controller.getStudent);
router.patch(
  "/:id/transfer",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  logActivity("UPDATE", "Student"),
  controller.transferStudent,
);
router.patch(
  "/:id",
  authorize("TENANT_ADMIN", "STAFF", "SUPER_ADMIN", "REGISTERED_AGENT"),
  logActivity("UPDATE", "Student"),
  controller.updateStudent,
);
router.delete(
  "/:id",
  authorize("TENANT_ADMIN", "SUPER_ADMIN"),
  logActivity("DELETE", "Student"),
  controller.deleteStudent,
);

module.exports = router;
