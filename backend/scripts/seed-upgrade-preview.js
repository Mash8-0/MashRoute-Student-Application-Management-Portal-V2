// Synthetic preview only. Never run against a production or shared database.
require("dotenv").config();
const prisma = require("../src/config/database");
const bcrypt = require("bcryptjs");
const fs = require("fs/promises");
const path = require("path");
async function main() {
  if (
    process.env.MASHROUTE_PREVIEW_FIXTURES !== "1" ||
    process.env.NODE_ENV === "production" ||
    !/^postgresql:\/\/[^@]+@127\.0\.0\.1:55439\/mashroute_test(?:\?|$)/.test(
      process.env.DATABASE_URL || "",
    )
  )
    throw new Error(
      "Preview requires the explicitly opted-in disposable localhost database",
    );
  const tenant = await prisma.tenant.upsert({
    where: { slug: "mashroute-upgrade-preview" },
    create: {
      name: "MashRoute — Synthetic Preview",
      slug: "mashroute-upgrade-preview",
      email: "preview@mashroute.example",
      status: "ACTIVE",
      maxStudents: 500,
      settings: { notificationMode: "PORTAL" },
    },
    update: {},
  });
  const password = await bcrypt.hash("MashRoutePreview!2026", 12);
  const users = {};
  for (const [key, role, name] of [
    ["admin", "TENANT_ADMIN", "Amina"],
    ["staff", "STAFF", "Daniel"],
    ["agent", "REGISTERED_AGENT", "Maya"],
  ])
    users[key] = await prisma.user.upsert({
      where: { email: `${key}@mashroute.example` },
      create: {
        tenantId: tenant.id,
        email: `${key}@mashroute.example`,
        password,
        firstName: name,
        lastName: "Preview",
        role,
        isActive: true,
      },
      update: { password },
    });
  await prisma.user.upsert({
    where: { email: 'superadmin@mashroute.example' },
    create: {
      email: 'superadmin@mashroute.example', password,
      firstName: 'Platform', lastName: 'Preview',
      role: 'SUPER_ADMIN', isActive: true,
    },
    update: { password },
  });
  const agent = await prisma.agent.upsert({
    where: { id: "preview-source-agency" },
    create: {
      id: "preview-source-agency",
      tenantId: tenant.id,
      type: "REGISTERED_AGENT",
      displayName: "Preview Education Agency",
      linkedUserId: users.agent.id,
      createdByUserId: users.admin.id,
    },
    update: {},
  });
  const student = await prisma.student.upsert({
    where: { id: "preview-student" },
    create: {
      id: "preview-student",
      tenantId: tenant.id,
      fullName: "Alex Morgan (Synthetic)",
      email: "alex@example.invalid",
      phone: "+60100000000",
      nationality: "Bangladeshi",
      sourceType: "REGISTERED_AGENT",
      sourceAgentId: agent.id,
      assignedStaffId: users.staff.id,
      createdById: users.admin.id,
      passportNumber: "SYNTHETIC-ONLY",
      profile: {
        passportCountry: "Bangladesh",
        passportExpiresAt: "2029-12-31",
        preferredLanguage: "English",
        fundingSource: "SELF",
        formStep: 3,
      },
    },
    update: {},
  });
  const university = await prisma.university.upsert({
    where: { id: "preview-university" },
    create: {
      id: "preview-university",
      tenantId: tenant.id,
      name: "Preview International University",
      country: "Malaysia",
      city: "Kuala Lumpur",
      courses: [],
    },
    update: {},
  });
  for (const [index, programme] of [
    [1, "Bachelor of Computing"],
    [2, "Bachelor of Business"],
  ]) {
    const app = await prisma.application.upsert({
      where: { id: `preview-application-${index}` },
      create: {
        id: `preview-application-${index}`,
        tenantId: tenant.id,
        studentId: student.id,
        universityId: university.id,
        agentId: users.staff.id,
        createdById: users.admin.id,
        referenceNo: `PREVIEW-2026-00${index}`,
        program: programme,
        intake: "January 2027",
      },
      update: {},
    });
    await prisma.paymentWorkflowTask.upsert({
      where: { id: `preview-task-${index}` },
      create: {
        id: `preview-task-${index}`,
        tenantId: tenant.id,
        studentId: student.id,
        applicationId: app.id,
        taskType: "ADMISSIONS_NEXT_ACTION",
        title:
          index === 1
            ? "Review passport and academic evidence"
            : "Confirm programme and intake preference",
        ownerId: users.staff.id,
        dueAt: new Date(Date.now() + (index === 1 ? 2 : -1) * 86400000),
        createdById: users.admin.id,
        priority: index === 1 ? "MEDIUM" : "HIGH",
      },
      update: {},
    });
    const scopeKey = JSON.stringify({
      universityId: university.id,
      campusId: null,
      programmeId: null,
      intakeId: null,
    });
    const req = await prisma.requirementVersion.upsert({
      where: { id: `preview-requirement-${index}` },
      create: {
        id: `preview-requirement-${index}`,
        tenantId: tenant.id,
        universityId: university.id,
        scopeKey,
        version: index,
        title: index === 1 ? "Computing admissions" : "Business admissions",
        rules: {
          profileFields:
            index === 1
              ? ["fullName", "passportNumber"]
              : ["fullName", "email", "nationality"],
          documentTypes: index === 1 ? ["PASSPORT"] : ["ACADEMIC_DOCUMENTS"],
          qualificationRequired: true,
          allowPendingResults: true,
        },
        maintainedById: users.admin.id,
      },
      update: {},
    });
    await prisma.application.update({
      where: { id: app.id },
      data: { requirementVersionId: req.id },
    });
  }
  await prisma.qualification.upsert({
    where: { legacyKey: "preview:qualification" },
    create: {
      tenantId: tenant.id,
      studentId: student.id,
      legacyKey: "preview:qualification",
      level: "HSC",
      name: "Higher Secondary Certificate",
      institution: "Synthetic Demonstration College",
      status: "PENDING",
      completionYear: 2026,
    },
    update: {},
  });
  await prisma.paymentDestinationAccount.upsert({
    where: { id: "preview-bank" },
    create: {
      id: "preview-bank",
      tenantId: tenant.id,
      accountType: "TENANT_ACCOUNT",
      label: "Synthetic company account",
      accountHolderName: "Preview Company",
      bankName: "Demonstration Bank",
      accountNumber: "TEST-DO-NOT-PAY",
      maskedAccountNumber: "TEST ONLY",
      currency: "MYR",
      createdByUserId: users.admin.id,
      updatedByUserId: users.admin.id,
      paymentInstructions: "Synthetic preview only. Do not send money.",
    },
    update: {},
  });
  console.log(
    "Synthetic preview prepared. Accounts: admin@mashroute.example, staff@mashroute.example, agent@mashroute.example, superadmin@mashroute.example. Password: MashRoutePreview!2026",
  );
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
