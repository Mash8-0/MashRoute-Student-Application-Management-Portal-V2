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
  return {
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
