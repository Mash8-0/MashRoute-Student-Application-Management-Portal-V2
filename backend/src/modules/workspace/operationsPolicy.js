const prisma = require("../../config/database");

// An application pins its university policy through its maintained requirement version.
async function operationsPolicy(application, db = prisma) {
  const [tenant, requirements] = await Promise.all([
    db.tenant.findUnique({ where: { id: application.tenantId } }),
    application.requirementVersionId
      ? db.requirementVersion.findFirst({
          where: {
            id: application.requirementVersionId,
            tenantId: application.tenantId,
            universityId: application.universityId,
          },
        })
      : null,
  ]);
  const fees = requirements?.rules?.feeConditions || {};
  const tuitionLines = await db.paymentFeeLine.findMany({
    where: { tenantId: application.tenantId, feeCode: "TUITION_FEE", section: { applicationId: application.id, status: { not: "CANCELLED" } } },
    include: { section: { select: { status: true } }, allocations: { where: { transaction: { status: "VERIFIED" } } } },
  });
  const { Decimal } = require("@prisma/client").Prisma;
  const tuitionCleared = tuitionLines.length
    ? tuitionLines.every(line => line.section.status === "NOT_REQUIRED" || line.allocations.reduce((sum, item) => sum.plus(item.amount), new Decimal(0)).gte(line.finalAmount))
    : application.tuitionVerificationStatus === "VERIFIED";
  return {
    tuitionCleared,
    emgsPaymentTiming:
      fees.emgsPaymentTiming ||
      tenant?.settings?.emgsPaymentTiming ||
      "BEFORE_SUBMISSION",
    tuitionBeforeArrival:
      fees.tuitionBeforeArrival ??
      tenant?.settings?.tuitionBeforeArrival ??
      true,
  };
}

module.exports = operationsPolicy;
