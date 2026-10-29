require("dotenv").config();
const prisma = require("../src/config/database");
async function main() {
  const report = {};
  report.students = await prisma.student.count();
  report.applications = await prisma.application.count();
  report.documents = await prisma.document.count();
  report.legacyPaidWithoutEvidence = await prisma.payment.count({
    where: { status: "PAID", verifiedAt: null },
  });
  report.studentsWithoutSource = await prisma.student.count({
    where: { sourceType: null },
  });
  report.unassignedStudents = await prisma.student.count({
    where: { assignedStaffId: null, deletedAt: null },
  });
  report.legacyInternalEmgsValues = await prisma.application.count({
    where: { emgsPercentage: { in: [72, 74, 76] } },
  });
  report.legacyAdmissionsNeedingReview = await prisma.application.count({
    where: { admissionStage: "DRAFT", status: { not: "DRAFT" } },
  });
  report.emgs = await prisma.emgsPaymentTransaction.groupBy({
    by: ["currency", "status", "destinationType"],
    _sum: { amount: true },
    _count: true,
  });
  report.studentPayments = await prisma.paymentSectionTransaction.groupBy({
    by: ["currency", "status", "destinationType"],
    _sum: { amount: true },
    _count: true,
  });
  report.submittedVersions = await prisma.submissionVersion.count();
  console.log(JSON.stringify(report, null, 2));
}
main()
  .catch(() => {
    console.error("Reconciliation failed; no records were changed");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
