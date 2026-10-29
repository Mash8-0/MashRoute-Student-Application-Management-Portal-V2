// Creates new follow-up work; it never invents historical admissions events or due dates.
require("dotenv").config();
const prisma = require("../src/config/database");
const apply = process.argv.includes("--apply");
async function main() {
  let cursor,
    scanned = 0,
    planned = 0,
    unowned = 0;
  while (true) {
    const rows = await prisma.application.findMany({
      where: {
        deletedAt: null,
        admissionStage: { notIn: ["REJECTED", "WITHDRAWN", "OFFER_DECLINED"] },
      },
      orderBy: { id: "asc" },
      take: 100,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        student: { select: { assignedStaffId: true } },
        tenant: { select: { status: true } },
      },
    });
    if (!rows.length) break;
    for (const app of rows) {
      scanned++;
      if (app.tenant.status !== "ACTIVE") continue;
      if (
        await prisma.paymentWorkflowTask.count({
          where: {
            applicationId: app.id,
            status: "PENDING",
            ownerId: { not: null },
            dueAt: { not: null },
          },
        })
      )
        continue;
      const owner = await prisma.user.findFirst({
        where: {
          tenantId: app.tenantId,
          isActive: true,
          deletedAt: null,
          OR: [
            { id: app.agentId || app.student.assignedStaffId || "" },
            { role: "TENANT_ADMIN" },
          ],
        },
        orderBy: { createdAt: "asc" },
      });
      if (!owner) {
        unowned++;
        continue;
      }
      planned++;
      if (apply)
        await prisma.paymentWorkflowTask.upsert({
          where: { id: `upgrade-case:${app.id}` },
          create: {
            id: `upgrade-case:${app.id}`,
            tenantId: app.tenantId,
            studentId: app.studentId,
            applicationId: app.id,
            ownerId: owner.id,
            createdById: owner.id,
            taskType: "CASE_REVIEW",
            title: "Review case, reconcile legacy state and set next action",
            description:
              "Created by the platform upgrade. Due date starts at migration execution; no historic deadline or submission is inferred.",
            dueAt: new Date(Date.now() + 3 * 86400000),
            history: [
              { source: "UPGRADE_BACKFILL", at: new Date().toISOString() },
            ],
          },
          update: {},
        });
    }
    cursor = rows.at(-1).id;
  }
  console.log(
    JSON.stringify({
      mode: apply ? "APPLIED" : "DRY_RUN",
      scanned,
      newFollowUps: planned,
      needsOwner: unowned,
    }),
  );
}
main()
  .catch(() => {
    console.error(
      "Workspace backfill stopped; safe to resume after reviewing database availability",
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
