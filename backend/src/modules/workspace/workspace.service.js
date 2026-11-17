const prisma = require("../../config/database");
const access = require("../../security/access");
const {
  completion,
  readiness,
  PROFILE_FIELDS,
  assertTransition,
} = require("./rules");
const { getPagination, getPaginationMeta } = require("../../utils/pagination");
const json = (value) => JSON.parse(JSON.stringify(value));
const text = (value, max = 2000) =>
  typeof value === "string" ? value.trim().slice(0, max) : null;
const assertRevision = (actual, expected) => {
  if (!Number.isInteger(expected) || actual !== expected)
    throw {
      statusCode: 409,
      code: "STALE_VERSION",
      message:
        "This record changed. Reload and review your changes before saving.",
    };
};
async function activity(
  tx,
  actor,
  tenantId,
  entity,
  entityId,
  action,
  newValue,
) {
  return tx.activityLog.create({
    data: {
      tenantId,
      userId: actor.id,
      entity,
      entityId,
      action,
      newValue: json(newValue),
    },
  });
}
async function event(tx, app, eventType, payload) {
  await tx.notificationEvent.upsert({
    where: { eventKey: `${app.id}:${app.admissionVersion}:${eventType}` },
    create: {
      tenantId: app.tenantId,
      applicationId: app.id,
      eventKey: `${app.id}:${app.admissionVersion}:${eventType}`,
      eventType,
      payload: json(payload),
    },
    update: {},
  });
}
async function applicationContext(actor, tenantId, id, db = prisma) {
  const app = await access.application(actor, tenantId, id, db);
  const [
    student,
    qualifications,
    englishAttempts,
    documents,
    reviews,
    intake,
    requirements,
    exception,
  ] = await Promise.all([
    db.student.findUnique({ where: { id: app.studentId } }),
    db.qualification.findMany({
      where: {
        studentId: app.studentId,
        tenantId: app.tenantId,
        id: { in: app.qualificationIds || [] },
      },
    }),
    db.englishAttempt.findMany({
      where: {
        studentId: app.studentId,
        tenantId: app.tenantId,
        id: { in: app.englishAttemptIds || [] },
      },
    }),
    db.document.findMany({
      where: {
        studentId: app.studentId,
        tenantId: app.tenantId,
        deletedAt: null,
        isActive: true,
        OR: [{ applicationId: null }, { applicationId: id }],
      },
    }),
    db.applicationDocumentReview.findMany({
      where: { applicationId: id, tenantId: app.tenantId },
      orderBy: { createdAt: "desc" },
    }),
    app.intakeId ? db.intake.findUnique({ where: { id: app.intakeId } }) : null,
    app.requirementVersionId
      ? db.requirementVersion.findFirst({
          where: {
            id: app.requirementVersionId,
            tenantId: app.tenantId,
            universityId: app.universityId,
          },
        })
      : null,
    app.intakeId
      ? db.lateIntakeApproval.findFirst({
          where: {
            applicationId: id,
            intakeId: app.intakeId,
            tenantId: app.tenantId,
            status: "APPROVED",
          },
        })
      : null,
  ]);
  const lastReview = app.admissionStage === "ACTION_REQUIRED" ? await db.activityLog.findFirst({ where: { tenantId: app.tenantId, entity: "Application", entityId: id, action: "ADMISSIONS_TRANSITION" }, orderBy: { createdAt: "desc" } }) : null;
  const context = {
    reviewNote: lastReview?.newValue?.reason || null,
    application: app,
    student,
    qualifications,
    englishAttempts,
    documents,
    reviews,
    intake,
    requirements,
    exceptionApproved: !!exception,
  };
  return { ...context, readiness: readiness(context), submissionReadiness: readiness({ ...context, requirements: null, qualifications: [], englishAttempts: [] }) };
}
async function getWorkspace(actor, tenantId, id) {
  const student = await access.student(actor, tenantId, id);
  const scope = access.tenantScope(actor, student.tenantId);
  const [applications, qualifications, englishAttempts, tasks, activityRows] =
    await Promise.all([
      prisma.application.findMany({
        where: {
          studentId: id,
          deletedAt: null,
          ...scope,
          AND: [access.applicationScope(actor)],
        },
        include: { university: { select: { name: true } } },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.qualification.findMany({
        where: { studentId: id, archivedAt: null, ...scope },
        orderBy: { createdAt: "asc" },
      }),
      prisma.englishAttempt.findMany({
        where: { studentId: id, archivedAt: null, ...scope },
        orderBy: { createdAt: "asc" },
      }),
      listTasks(actor, tenantId, { studentId: id, limit: 100 }),
      prisma.activityLog.findMany({
        where: { ...scope, entity: "Student", entityId: id },
        select: { id: true, action: true, createdAt: true },
        take: 30,
        orderBy: { createdAt: "desc" },
      }),
    ]);
  return {
    student,
    completion: (
      await require("../students/profile.service").review(actor, tenantId, id)
    ).completion,
    activeApplicationCount: applications.filter(
      (a) =>
        !["REJECTED", "WITHDRAWN", "OFFER_DECLINED"].includes(a.admissionStage),
    ).length,
    applications,
    qualifications,
    englishAttempts,
    tasks: tasks.rows,
    activity: activityRows,
  };
}
async function saveEducation(...args) {
  return require("../students/records.service").save(...args);
}
async function requirements(actor, tenantId, universityId, query = {}) {
  await access.university(actor, tenantId, universityId);
  return prisma.requirementVersion.findMany({
    where: {
      tenantId,
      universityId,
      AND: [
        {
          OR: [
            { campusId: null },
            ...(query.campusId ? [{ campusId: query.campusId }] : []),
          ],
        },
        {
          OR: [
            { programmeId: null },
            ...(query.programmeId ? [{ programmeId: query.programmeId }] : []),
          ],
        },
        {
          OR: [
            { intakeId: null },
            ...(query.intakeId ? [{ intakeId: query.intakeId }] : []),
          ],
        },
      ],
    },
    orderBy: { version: "desc" },
  });
}
async function createRequirements(actor, tenantId, body) {
  if (!access.admin(actor))
    access.fail("Admissions administration required", 403);
  await access.university(actor, tenantId, body.universityId);
  const rules = body.rules || {};
  const feeRules = rules.feeConditions || {};
  if (
    feeRules.emgsPaymentTiming &&
    !["BEFORE_SUBMISSION", "BEFORE_ARRIVAL", "AFTER_ARRIVAL"].includes(
      feeRules.emgsPaymentTiming,
    )
  )
    access.fail("Invalid EMGS payment timing", 400);
  if (
    feeRules.tuitionBeforeArrival !== undefined &&
    typeof feeRules.tuitionBeforeArrival !== "boolean"
  )
    access.fail("Invalid tuition policy", 400);
  if (
    rules.academicLevels &&
    (!Array.isArray(rules.academicLevels) ||
      rules.academicLevels.some((v) => typeof v !== "string" || v.length > 100))
  )
    access.fail("Invalid academic levels", 400);
  if (
    rules.reviewRequirements &&
    (!Array.isArray(rules.reviewRequirements) ||
      rules.reviewRequirements.some(
        (v) => typeof v !== "string" || v.length > 500,
      ))
  )
    access.fail("Invalid review requirements", 400);
  if (
    rules.englishMinimum !== undefined &&
    rules.englishMinimum !== "" &&
    (!Number.isFinite(Number(rules.englishMinimum)) ||
      Number(rules.englishMinimum) < 0)
  )
    access.fail("Invalid English minimum", 400);
  if (
    rules.academicMinimum !== undefined &&
    rules.academicMinimum !== "" &&
    (!Number.isFinite(Number(rules.academicMinimum)) ||
      Number(rules.academicMinimum) < 0 ||
      !rules.academicGradingScale)
  )
    access.fail("Academic minimum needs a valid result and grading scale", 400);
  if (
    !Array.isArray(rules.profileFields) ||
    rules.profileFields.some((k) => !PROFILE_FIELDS.includes(k))
  )
    access.fail("Unsupported required profile field", 400);
  if (
    !Array.isArray(rules.documentTypes) ||
    rules.documentTypes.some(
      (t) => !Object.keys(require("@prisma/client").DocumentType).includes(t),
    )
  )
    access.fail("Invalid document checklist", 400);
  if (rules.deadline && Number.isNaN(new Date(rules.deadline).getTime()))
    access.fail("Invalid deadline", 400);
  const scope = {
    universityId: body.universityId,
    campusId: text(body.campusId),
    programmeId: text(body.programmeId),
    intakeId: text(body.intakeId),
  };
  if (scope.intakeId) {
    const intake = await prisma.intake.findFirst({
      where: { id: scope.intakeId, tenantId, universityId: scope.universityId },
    });
    if (!intake) access.fail("Invalid intake", 400);
  }
  const scopeKey = JSON.stringify(scope);
  return prisma.$transaction(
    async (tx) => {
      const latest = await tx.requirementVersion.findFirst({
        where: { tenantId, scopeKey },
        orderBy: { version: "desc" },
      });
      return tx.requirementVersion.create({
        data: {
          tenantId,
          ...scope,
          scopeKey,
          version: (latest?.version || 0) + 1,
          title: text(body.title) || "Admissions requirements",
          rules: json(rules),
          maintainedById: actor.id,
        },
      });
    },
    { isolationLevel: "Serializable" },
  );
}
async function selectRecords(actor, tenantId, id, body) {
  const app = await access.application(actor, tenantId, id);
  if (!["DRAFT", "ACTION_REQUIRED"].includes(app.admissionStage) && !(app.admissionStage === "INTERNAL_REVIEW" && access.admin(actor)))
    access.fail("Return to Action Required before revising selections", 409);
  assertRevision(app.admissionVersion, body.version);
  const choices = await requirements(
    actor,
    app.tenantId,
    app.universityId,
    app,
  );
  if (body.requirementVersionId && !choices.some((r) => r.id === body.requirementVersionId))
    access.fail("Requirement version does not match this application", 400);
  const data = { requirementVersionId: body.requirementVersionId || null };
  for (const [key, model] of [
    ["qualificationIds", "qualification"],
    ["englishAttemptIds", "englishAttempt"],
  ]) {
    data[key] = Array.isArray(body[key]) ? [...new Set(body[key])] : [];
    const count = await prisma[model].count({
      where: {
        id: { in: data[key] },
        archivedAt: null,
        studentId: app.studentId,
        tenantId: app.tenantId,
      },
    });
    if (count !== data[key].length)
      access.fail("Selected education does not belong to the student", 400);
  }
  return prisma.application.update({
    where: { id, admissionVersion: body.version },
    data: { ...data, admissionVersion: { increment: 1 } },
  });
}
async function transition(actor, tenantId, id, body) {
  return prisma.$transaction(
    async (tx) => {
      const context = await applicationContext(actor, tenantId, id, tx);
      const app = context.application;
      assertRevision(app.admissionVersion, body.version);
      assertTransition(app.admissionStage, body.stage);
      if (
        [
          "ACTION_REQUIRED",
          "READY_TO_SUBMIT",
          "UNDER_UNIVERSITY_REVIEW",
          "CONDITIONAL_OFFER",
          "FULL_OFFER_ISSUED",
          "REJECTED",
          "SUBMITTED_TO_UNIVERSITY",
        ].includes(body.stage) &&
        !access.admin(actor)
      )
        access.fail("Admissions reviewer permission required", 403);
      if (
        [
          "ACTION_REQUIRED",
          "REJECTED",
          "WITHDRAWN",
          "DEFERRED",
          "OFFER_DECLINED",
        ].includes(body.stage) &&
        !text(body.reason)
      )
        access.fail("A reason is required", 400);
      if (
        [
          "INTERNAL_REVIEW",
          "READY_TO_SUBMIT",
          "SUBMITTED_TO_UNIVERSITY",
        ].includes(body.stage)
      ) {
        const checks = body.stage === "INTERNAL_REVIEW" ? context.submissionReadiness : context.readiness;
        if (checks.missing.length)
          access.fail(checks.missing.join(" "), 422);
        if (
          body.stage === "READY_TO_SUBMIT" &&
          context.readiness.review.length &&
          !text(body.reason)
        )
          access.fail(
            "Record an admissions assessment of the conditional pathway",
            422,
          );
      }
      if (body.stage === "READY_TO_SUBMIT" && body.reviewConfirmed !== true)
        access.fail("Confirm that you have reviewed the student details and documents before accepting.", 422);
      const data = {
        admissionStage: body.stage,
        workflowStage: body.stage,
        admissionVersion: { increment: 1 },
        completedAt: null,
      };
      const offerStage = ["CONDITIONAL_OFFER", "FULL_OFFER_ISSUED"].includes(body.stage);
      if (offerStage || body.stage === "SUBMITTED_TO_UNIVERSITY") {
        const document = await require("./workflowDocuments").optionalApplicationDocument(actor, app.tenantId, app, body.evidenceDocumentId, tx);
        if (offerStage) {
          if (!document || document.type !== "OFFER_LETTER") access.fail("Upload the university offer letter first", 400);
          data.offerLetterUrl = document.fileUrl;
          data.offerLetterUploadedById = document.uploadedById || actor.id;
          data.offerLetterUploadedAt = document.createdAt;
        }
      }
      if (body.stage === "CONDITIONAL_OFFER") {
        if (
          !Array.isArray(body.conditions) ||
          !body.conditions.length ||
          body.conditions.some(
            (c) =>
              !text(c.description) ||
              !c.dueAt ||
              Number.isNaN(new Date(c.dueAt).getTime()),
          )
        )
          access.fail("Offer conditions need descriptions and due dates", 400);
        data.offerConditions = json(body.conditions);
      }
      if (body.stage === "SUBMITTED_TO_UNIVERSITY") {
        const submittedAt = body.submittedAt ? new Date(body.submittedAt) : new Date();
        if (Number.isNaN(submittedAt.getTime()) || submittedAt > new Date())
          access.fail("Choose a valid submission date on or before now", 400);
        const latest = await tx.submissionVersion.findFirst({
          where: { applicationId: id },
          orderBy: { version: "desc" },
        });
        await tx.submissionVersion.create({
          data: {
            tenantId: app.tenantId,
            applicationId: id,
            version: (latest?.version || 0) + 1,
            snapshot: json(
              require("./applicationPack").submissionSnapshot(context),
            ),
            declaration: text(body.declaration) || "Marked as sent to university by tenant admin",
            channel: text(body.channel) || "Tenant admin confirmation",
            reference: text(body.reference) || null,
            evidenceDocumentId: body.evidenceDocumentId || null,
            submittedAt,
            recordedById: actor.id,
          },
        });
        data.submittedAt = submittedAt;
        data.status = "AWAITING_OFFER_LETTER";
      }
      if (body.stage === "INTERNAL_REVIEW") data.status = "SUBMITTED";
      if (body.stage === "ACTION_REQUIRED") {
        data.isAccepted = false;
        data.status = "AWAITING_VERIFICATION";
      }
      if (body.stage === "DRAFT") { data.status = "DRAFT"; data.isAccepted = false; }
      if (body.stage === "REJECTED") data.status = "REJECTED";
      if (body.stage === "READY_TO_SUBMIT") {
        data.isAccepted = true;
        data.acceptedAt = new Date();
        data.acceptedById = actor.id;
        data.status = "ACCEPTED";
      }
      if (body.stage === "UNDER_UNIVERSITY_REVIEW")
        data.status = "AWAITING_OFFER_LETTER";
      if (body.stage === "FULL_OFFER_ISSUED")
        data.status = "OFFER_LETTER_ISSUED";
      const updated = await tx.application.update({
        where: { id, admissionVersion: body.version },
        data,
      });
      await activity(
        tx,
        actor,
        app.tenantId,
        "Application",
        id,
        "ADMISSIONS_TRANSITION",
        {
          from: app.admissionStage,
          to: body.stage,
          reason: text(body.reason),
          reference: text(body.reference),
          evidenceDocumentId: body.evidenceDocumentId,
          reviewConfirmed: body.reviewConfirmed === true,
        },
      );
      await tx.statusHistory.create({ data: { applicationId: id, changedById: actor.id, fromStatus: app.status, toStatus: updated.status, notes: text(body.reason) || ({ INTERNAL_REVIEW: "Submitted for tenant admin review", READY_TO_SUBMIT: "Reviewed and accepted by tenant admin", SUBMITTED_TO_UNIVERSITY: "Sent to university; awaiting offer letter", FULL_OFFER_ISSUED: "University offer letter received" }[body.stage] || body.stage.toLowerCase().replaceAll("_", " ")) } });
      await tx.paymentWorkflowTask.updateMany({
        where: {
          applicationId: id,
          taskType: "ADMISSIONS_NEXT_ACTION",
          status: "PENDING",
        },
        data: {
          status: "COMPLETED",
          completedById: actor.id,
          completedAt: new Date(),
        },
      });
      if (!["WITHDRAWN", "REJECTED", "OFFER_DECLINED"].includes(body.stage)) {
        const reviewer = body.stage === "INTERNAL_REVIEW" ? await tx.user.findFirst({ where: { tenantId: app.tenantId, role: "TENANT_ADMIN", isActive: true, deletedAt: null }, orderBy: { createdAt: "asc" } }) : null;
        const taskType = "ADMISSIONS_NEXT_ACTION";
        const dueAt = body.dueAt
          ? new Date(body.dueAt)
          : new Date(Date.now() + 3 * 86400000);
        if (Number.isNaN(dueAt.getTime()))
          access.fail("Invalid follow-up due date", 400);
        const title =
          {
            INTERNAL_REVIEW: "Review and accept application",
            ACTION_REQUIRED: "Resolve admissions corrections",
            READY_TO_SUBMIT: "Submit application to university",
            SUBMITTED_TO_UNIVERSITY: "Follow up on university offer letter",
            UNDER_UNIVERSITY_REVIEW: "Follow up on university offer letter",
            CONDITIONAL_OFFER: "Resolve offer conditions",
            FULL_OFFER_ISSUED: "Arrange EMGS payment",
            OFFER_ACCEPTED: "Arrange EMGS payment",
            DEFERRED: "Select deferred intake",
          }[body.stage] || "Follow up on application";
        await tx.paymentWorkflowTask.create({
          data: {
            id: `admissions:${id}:${updated.admissionVersion}`,
            tenantId: app.tenantId,
            studentId: app.studentId,
            applicationId: id,
            ownerId: body.stage === "INTERNAL_REVIEW" ? reviewer?.id : app.agentId || context.student.assignedStaffId,
            taskType,
            title,
            description: text(body.reason),
            dueAt,
            createdById: actor.id,
          },
        });
      }
      await event(
        tx,
        updated,
        body.stage === "FULL_OFFER_ISSUED"
          ? "OFFER_LETTER_RECEIVED"
          : "ADMISSIONS_CHANGED",
        {
          stage: body.stage,
          evidenceDocumentId: body.evidenceDocumentId || null,
          actorId: actor.id,
        },
      );
      return updated;
    },
    { isolationLevel: "Serializable" },
  );
}
async function reviewDocument(actor, tenantId, applicationId, body) {
  if (!access.admin(actor))
    access.fail("Document reviewer permission required", 403);
  const app = await access.application(actor, tenantId, applicationId);
  const doc = await access.document(actor, app.tenantId, body.documentId);
  if (
    doc.studentId !== app.studentId ||
    (doc.applicationId && doc.applicationId !== app.id) ||
    !doc.isActive
  )
    access.fail("Document version does not belong to this application", 400);
  if (!["UNDER_REVIEW", "ACCEPTED", "REJECTED"].includes(body.status))
    access.fail("Invalid review decision", 400);
  if (body.status === "REJECTED" && !text(body.reason))
    access.fail("Explain the correction needed", 400);
  return prisma.$transaction(async (tx) => {
    const row = await tx.applicationDocumentReview.create({
      data: {
        tenantId: app.tenantId,
        applicationId,
        documentId: doc.id,
        status: body.status,
        reason: text(body.reason),
        reviewerId: actor.id,
      },
    });
    await activity(
      tx,
      actor,
      app.tenantId,
      "Application",
      app.id,
      "DOCUMENT_REVIEW",
      { documentId: doc.id, status: body.status, reason: text(body.reason) },
    );
    if (body.status === "REJECTED")
      await tx.paymentWorkflowTask.upsert({
        where: { id: `document-request:${app.id}:${doc.type}` },
        create: {
          id: `document-request:${app.id}:${doc.type}`,
          tenantId: app.tenantId,
          applicationId: app.id,
          studentId: app.studentId,
          ownerId: app.agentId,
          taskType: `DOCUMENT:${doc.type}`,
          title: `Correct ${doc.type.replaceAll("_", " ")}`,
          description: text(body.reason),
          dueAt: new Date(Date.now() + 3 * 86400000),
          createdById: actor.id,
        },
        update: {
          status: "PENDING",
          description: text(body.reason),
          completedAt: null,
          completedById: null,
        },
      });
    if (body.status === "ACCEPTED")
      await tx.paymentWorkflowTask.updateMany({
        where: {
          applicationId,
          taskType: `DOCUMENT:${doc.type}`,
          status: "PENDING",
        },
        data: {
          status: "COMPLETED",
          evidence: doc.id,
          completedById: actor.id,
          completedAt: new Date(),
        },
      });
    return row;
  });
}
async function listTasks(actor, tenantId, query = {}) {
  const { page, limit, skip } = getPagination(query);
  const apps = await prisma.application.findMany({
    where: {
      ...access.tenantScope(actor, tenantId),
      deletedAt: null,
      AND: [access.applicationScope(actor)],
      ...(query.studentId ? { studentId: query.studentId } : {}),
    },
    select: { id: true },
  });
  const students = await prisma.student.findMany({
    where: {
      ...access.tenantScope(actor, tenantId),
      deletedAt: null,
      AND: [access.studentScope(actor)],
      ...(query.studentId ? { id: query.studentId } : {}),
    },
    select: { id: true },
  });
  const where = {
    ...access.tenantScope(actor, tenantId),
    OR: [
      { applicationId: { in: apps.map((a) => a.id) } },
      { applicationId: null, studentId: { in: students.map((s) => s.id) } },
    ],
    ...(query.view === "mine" ? { ownerId: actor.id } : {}),
    ...(query.view === "unassigned" ? { ownerId: null } : {}),
    status: query.status || "PENDING",
  };
  if (query.view === "overdue") where.dueAt = { lt: new Date() };
  if (query.view === "soon")
    where.dueAt = { gte: new Date(), lte: new Date(Date.now() + 7 * 86400000) };
  if (query.view === "deadlines")
    where.dueAt = { lte: new Date(Date.now() + 7 * 86400000) };
  if (query.applicationId) where.AND = [{ applicationId: query.applicationId }];
  const [rows, total] = await Promise.all([
    prisma.paymentWorkflowTask.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ dueAt: "asc" }, { createdAt: "asc" }],
    }),
    prisma.paymentWorkflowTask.count({ where }),
  ]);
  const owners = await prisma.user.findMany({
    where: {
      id: { in: [...new Set(rows.map((r) => r.ownerId).filter(Boolean))] },
      tenantId,
    },
    select: { id: true, firstName: true, lastName: true },
  });
  return {
    rows: rows.map((r) => ({
      ...r,
      owner: owners.find((o) => o.id === r.ownerId) || null,
    })),
    pagination: getPaginationMeta(total, page, limit),
  };
}
async function saveTask(actor, tenantId, body, id) {
  const current = id
    ? await prisma.paymentWorkflowTask.findFirst({
        where: { id, ...access.tenantScope(actor, tenantId) },
      })
    : null;
  if (id && !current) access.fail();
  const applicationId = current?.applicationId || body.applicationId;
  const app = applicationId
    ? await access.application(actor, tenantId, applicationId)
    : null;
  const student = await access.student(
    actor,
    tenantId,
    app?.studentId || current?.studentId || body.studentId,
  );
  if (current) assertRevision(current.revision, body.revision);
  const ownerId =
    body.ownerId === undefined
      ? current?.ownerId || actor.id
      : body.ownerId || null;
  if (ownerId && ownerId !== actor.id && !access.admin(actor))
    access.fail("Only administrators assign work to others", 403);
  if (ownerId) {
    const owner = await prisma.user.findFirst({
      where: {
        id: ownerId,
        tenantId: student.tenantId,
        deletedAt: null,
        isActive: true,
      },
    });
    if (!owner) access.fail("Invalid task owner", 400);
    if (app) await access.application(owner, student.tenantId, app.id);
    else await access.student(owner, student.tenantId, student.id);
  }
  const status = body.status || current?.status || "PENDING";
  if (!["PENDING", "COMPLETED", "CANCELLED"].includes(status))
    access.fail("Invalid task status", 400);
  if (status !== "PENDING" && !text(body.evidence))
    access.fail("Completion evidence or cancellation reason is required", 400);
  if (current?.taskType.startsWith("DOCUMENT:") && status === "COMPLETED")
    access.fail(
      "This task completes when the reviewer accepts the document",
      409,
    );
  const dueAt = body.dueAt ? new Date(body.dueAt) : current?.dueAt;
  if (!dueAt || Number.isNaN(dueAt.getTime()))
    access.fail("A valid due date is required", 400);
  const priority = body.priority || current?.priority || "MEDIUM";
  if (!["LOW", "MEDIUM", "HIGH", "URGENT"].includes(priority))
    access.fail("Invalid priority", 400);
  const data = {
    ownerId,
    dueAt,
    priority,
    title: text(body.title) || current?.title,
    description: text(body.description) || current?.description,
    status,
    evidence: text(body.evidence),
    history: [
      ...(current?.history || []),
      {
        actorId: actor.id,
        status,
        at: new Date().toISOString(),
        evidence: text(body.evidence),
      },
    ],
    ...(status === "COMPLETED"
      ? { completedAt: new Date(), completedById: actor.id }
      : { completedAt: null, completedById: null }),
  };
  if (!data.title) access.fail("Task title is required", 400);
  if (id)
    return prisma.paymentWorkflowTask.update({
      where: { id, revision: body.revision },
      data: { ...data, revision: { increment: 1 } },
    });
  return prisma.paymentWorkflowTask.create({
    data: {
      ...data,
      tenantId: student.tenantId,
      studentId: student.id,
      applicationId: app?.id,
      taskType: text(body.taskType) || "FOLLOW_UP",
      createdById: actor.id,
    },
  });
}
module.exports = {
  getWorkspace,
  saveEducation,
  applicationContext,
  createRequirements,
  requirements,
  selectRecords,
  transition,
  reviewDocument,
  listTasks,
  saveTask,
  assertRevision,
  activity,
};
