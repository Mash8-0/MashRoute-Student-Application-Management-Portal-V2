const prisma = require("../config/database");
const fail = (message = "Record not found", statusCode = 404) => {
  throw { statusCode, message };
};
const admin = (actor) => ["SUPER_ADMIN", "TENANT_ADMIN"].includes(actor?.role);
function tenantScope(actor, tenantId) {
  if (!actor?.id) fail("Authentication required", 401);
  if (actor.role === "SUPER_ADMIN") return tenantId ? { tenantId } : {};
  if (!actor.tenantId || (tenantId && actor.tenantId !== tenantId))
    fail("Cross-tenant access denied", 403);
  return { tenantId: actor.tenantId };
}
function studentScope(actor) {
  if (admin(actor)) return {};
  if (actor.role === "REGISTERED_AGENT")
    return { sourceAgent: { linkedUserId: actor.id, status: "ACTIVE" } };
  return {
    OR: [
      { assignedStaffId: actor.id },
      { applications: { some: { agentId: actor.id, deletedAt: null } } },
    ],
  };
}
function applicationScope(actor) {
  if (admin(actor)) return {};
  if (actor.role === "REGISTERED_AGENT")
    return {
      student: { sourceAgent: { linkedUserId: actor.id, status: "ACTIVE" } },
    };
  return {
    OR: [{ agentId: actor.id }, { student: { assignedStaffId: actor.id } }],
  };
}
async function student(actor, tenantId, id, db = prisma) {
  if (typeof id !== "string" || !id) fail();
  const row = await db.student.findFirst({
    where: {
      id,
      ...tenantScope(actor, tenantId),
      deletedAt: null,
      AND: [studentScope(actor)],
    },
  });
  if (!row) fail();
  return row;
}
async function application(actor, tenantId, id, db = prisma) {
  if (typeof id !== "string" || !id) fail();
  const row = await db.application.findFirst({
    where: {
      id,
      ...tenantScope(actor, tenantId),
      deletedAt: null,
      student: { deletedAt: null },
      AND: [applicationScope(actor)],
    },
  });
  if (!row) fail();
  return row;
}
async function document(actor, tenantId, id, db = prisma) {
  if (typeof id !== "string" || !id) fail();
  const row = await db.document.findFirst({
    where: { id, ...tenantScope(actor, tenantId), deletedAt: null },
  });
  if (!row) fail();
  await student(actor, row.tenantId, row.studentId, db);
  if (row.applicationId) {
    const app = await application(actor, row.tenantId, row.applicationId, db);
    if (app.studentId !== row.studentId) fail();
  }
  return row;
}
async function university(
  actor,
  tenantId,
  id,
  { owned = false, db = prisma } = {},
) {
  if (typeof id !== "string" || !id) fail();
  tenantScope(actor, tenantId);
  const where = { id, isActive: true };
  if (actor.role !== "SUPER_ADMIN")
    where.OR = owned
      ? [{ tenantId }]
      : [
          { tenantId },
          { tenantId: null, assignedTenants: { some: { id: tenantId } } },
        ];
  const row = await db.university.findFirst({ where });
  if (!row) fail("University is unavailable or not owned by your tenant");
  return row;
}
function guard(kind, param) {
  return async (req, _res, next) => {
    try {
      await module.exports[kind](req.user, req.tenantId, req.params[param]);
      next();
    } catch (err) {
      next(err);
    }
  };
}
function resourceParam(router, param, kind) {
  router.param(param, async (req, _res, next, id) => {
    try {
      if (
        admin(req.user) &&
        ["application", "student"].includes(kind) &&
        /\/(restore|permanent)$/.test(req.path)
      ) {
        const row = await prisma[kind].findFirst({
          where: { id, ...tenantScope(req.user, req.tenantId) },
        });
        if (!row) fail();
        next();
        return;
      }
      if (["student", "application", "document"].includes(kind))
        await module.exports[kind](req.user, req.tenantId, id);
      else {
        const row = await prisma[kind].findFirst({
          where: { id, ...tenantScope(req.user, req.tenantId) },
        });
        if (!row) fail();
        if (row.applicationId)
          await application(req.user, req.tenantId, row.applicationId);
        else if (row.studentId)
          await student(req.user, req.tenantId, row.studentId);
        else if (!admin(req.user)) fail("Insufficient permissions", 403);
      }
      next();
    } catch (err) {
      next(err);
    }
  });
}
async function relationships(req, _res, next) {
  try {
    const { studentId, applicationId, universityId, agentId } = req.body || {};
    if (studentId) await student(req.user, req.tenantId, studentId);
    if (applicationId) {
      const app = await application(req.user, req.tenantId, applicationId);
      if (studentId && studentId !== app.studentId)
        fail("Student and application do not match", 400);
    }
    if (universityId) await university(req.user, req.tenantId, universityId);
    if (Object.hasOwn(req.body || {}, "agentId") && !admin(req.user)) {
      const current = req.params.id
        ? await application(req.user, req.tenantId, req.params.id)
        : null;
      if (
        current
          ? agentId !== current.agentId
          : agentId && agentId !== req.user.id
      )
        fail("Assignment requires administrator permission", 403);
    }
    if (agentId) {
      if (!admin(req.user) && !req.params.id && agentId !== req.user.id)
        fail("Assignment requires administrator permission", 403);
      const user = await prisma.user.findFirst({
        where: {
          id: agentId,
          tenantId: req.tenantId,
          isActive: true,
          deletedAt: null,
          role: { in: ["STAFF", "TENANT_ADMIN"] },
        },
      });
      if (!user) fail("Invalid assigned staff", 400);
    }
    next();
  } catch (err) {
    next(err);
  }
}
module.exports = {
  admin,
  fail,
  tenantScope,
  studentScope,
  applicationScope,
  student,
  application,
  document,
  university,
  guard,
  resourceParam,
  relationships,
};
