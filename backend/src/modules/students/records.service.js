const prisma = require("../../config/database");
const access = require("../../security/access");
const R = require("./profileRules");
const { countries } = require("./locations");
function grade(body, current = {}) {
  const result = R.str(body.result, 500),
    scale = body.gradingScale || null;
  if (
    scale &&
    !Object.hasOwn(R.GRADES, scale) &&
    scale !== current.gradingScale
  )
    R.fail("gradingScale", "Select CGPA 4.00 or GPA 5.00");
  if (Object.hasOwn(R.GRADES, scale) && result !== null) {
    if (!/^\d+(\.\d+)?$/.test(result) || Number(result) > R.GRADES[scale])
      R.fail(
        "result",
        `Enter a numeric grade between 0 and ${R.GRADES[scale]}`,
      );
  } else if (result && /^-[\d.]+$/.test(result))
    R.fail("result", "Grade cannot be negative");
  return { result, gradingScale: scale };
}
function checkScore(value, scale, field, component = false) {
  const score = R.str(value, 40);
  if (!score) return null;
  if (!/^\d+(\.\d+)?$/.test(score))
    R.fail(field, "Enter a non-negative numeric score");
  if (
    scale &&
    (Number(score) < scale.min ||
      Number(score) >
        (component ? scale.componentMax || scale.max : scale.max) ||
      Math.abs(
        Number(score) / scale.step - Math.round(Number(score) / scale.step),
      ) > 1e-8)
  )
    R.fail(
      field,
      `Score must be ${scale.min}–${component ? scale.componentMax || scale.max : scale.max}, in increments of ${scale.step}`,
    );
  return score;
}
async function cleanRecord(kind, body, current = {}, tenant = {}) {
  const data = {};
  if (kind === "qualifications") {
    data.level = R.str(body.level, 100);
    if (!Object.hasOwn(R.LEVELS, data.level) && data.level !== current.level)
      R.fail("level", "Select a supported Study Level");
    if (!data.level) R.fail("level", "Select Study Level");
    data.name = R.str(body.name, 300) || R.LEVELS[data.level] || current.name;
    for (const key of [
      "institution",
      "country",
      "countryCode",
      "awardingBody",
      "fieldOfStudy",
      "resultType",
    ])
      data[key] = R.str(body[key], 500);
    if (!data.institution && !current.legacyKey)
      R.fail("institution", "Enter Institution Name");
    if (data.countryCode) {
      const c = (await countries()).find((c) => c.iso2 === data.countryCode);
      if (!c) R.fail("countryCode", "Select Institution’s Country");
      data.country = c.name;
    }
    Object.assign(data, grade(body, current));
    if (
      body.completionYear !== undefined &&
      body.completionYear !== "" &&
      body.completionYear !== null
    ) {
      data.completionYear = Number(body.completionYear);
      if (
        !/^\d{4}$/.test(String(body.completionYear)) ||
        data.completionYear < 1000 ||
        data.completionYear > new Date().getUTCFullYear()
      )
        R.fail(
          "completionYear",
          "Enter a valid completion year that is not in the future",
        );
    } else data.completionYear = null;
    data.status = body.status || current.status || "COMPLETED";
    if (!["COMPLETED", "PENDING", "NO_CERTIFICATE"].includes(data.status))
      R.fail("status", "Invalid qualification status");
    for (const key of ["startedAt", "endedAt"])
      if (body[key] !== undefined)
        data[key] = body[key] ? new Date(R.dateOnly(body[key], key)) : null;
  } else {
    data.testType = body.testType;
    if (!R.TESTS.includes(data.testType))
      R.fail("testType", "Select a supported English qualification");
    if (current.id && current.testType !== data.testType)
      R.fail(
        "testType",
        "Add a new result when changing test type to preserve the previous result and its evidence",
      );
    if (["MOI", "NONE"].includes(data.testType))
      return {
        testType: data.testType,
        status: "COMPLETED",
        testMode: null,
        publishedAt: null,
        expiresAt: null,
        testedAt: null,
        overallScore: null,
        reference: null,
        scoreScale: null,
        componentScores: {},
      };
    data.status = body.status || "PENDING";
    if (!["PENDING", "COMPLETED"].includes(data.status))
      R.fail("status", "Select Pending Result or Result Available");
    data.testMode = body.testMode || null;
    if (data.testMode && !["ONLINE", "PHYSICAL"].includes(data.testMode))
      R.fail("testMode", "Select Online or Physical");
    data.reference = R.str(body.reference, 300);
    const published = R.dateOnly(body.publishedAt, "publishedAt", true),
      expires = R.dateOnly(body.expiresAt, "expiresAt");
    if (published && expires && expires <= published)
      R.fail("expiresAt", "Expiry must follow publication");
    data.publishedAt = published ? new Date(published) : null;
    data.expiresAt = expires ? new Date(expires) : null;
    if (body.testedAt !== undefined)
      data.testedAt = body.testedAt
        ? new Date(R.dateOnly(body.testedAt, "testedAt", true))
        : null;
    const scaleId = data.testType === "TOEFL" ? body.scoreScale : data.testType;
    if (
      data.testType === "TOEFL" &&
      body.scoreScale &&
      !["TOEFL_IBT_120", "TOEFL_IBT_6"].includes(body.scoreScale)
    )
      R.fail(
        "scoreScale",
        "Select the score scale printed on the TOEFL result",
      );
    const scale =
      R.SCORE_SCALES[scaleId] ||
      tenant.settings?.englishScoreScales?.[data.testType];
    data.scoreScale = R.str(scaleId, 100);
    data.overallScore = checkScore(body.overallScore, scale, "overallScore");
    data.componentScores = {};
    for (const key of ["listening", "reading", "writing", "speaking"]) {
      const value = checkScore(
        body.componentScores?.[key],
        scale,
        `componentScores.${key}`,
        true,
      );
      if (value !== null) data.componentScores[key] = value;
    }
    if (data.status === "COMPLETED") {
      if (!data.testMode && !current.legacyKey)
        R.fail("testMode", "Select Test Mode for an available result");
      if (!published && !current.legacyKey)
        R.fail(
          "publishedAt",
          "Enter Result’s Publish Date for an available result",
        );
      if (!data.overallScore)
        R.fail("overallScore", "Enter Overall Score for an available result");
      if (data.testType === "TOEFL" && !scale)
        R.fail("scoreScale", "Select the scale printed on the TOEFL result");
    }
  }
  return data;
}
async function save(actor, tenantId, studentId, kind, body) {
  const student = await access.student(actor, tenantId, studentId);
  const model = kind === "qualifications" ? "qualification" : "englishAttempt";
  const requestKey =
    !body.id && body.requestKey
      ? `${student.tenantId}:${studentId}:${kind}:${String(body.requestKey).slice(0, 100)}`
      : null;
  if (requestKey) {
    const row = await prisma[model].findUnique({ where: { requestKey } });
    if (row) return row;
  }
  const current = body.id
    ? await prisma[model].findFirst({
        where: {
          id: body.id,
          studentId,
          tenantId: student.tenantId,
          archivedAt: null,
        },
      })
    : {};
  if (!current) access.fail();
  if (body.id)
    require("../workspace/workspace.service").assertRevision(
      current.version,
      body.version,
    );
  const tenant = await prisma.tenant.findUnique({
    where: { id: student.tenantId },
  });
  const data = await cleanRecord(kind, body, current, tenant);
  data.documentIds =
    data.testType === "NONE"
      ? []
      : Array.isArray(body.documentIds)
        ? [...new Set(body.documentIds)]
        : current.documentIds || [];
  for (const id of data.documentIds) {
    const doc = await access.document(actor, student.tenantId, id);
    if (doc.studentId !== studentId || !doc.isActive)
      R.fail("documentIds", "Select active evidence belonging to this student");
    if (
      kind === "english" &&
      (doc.type !== R.ENGLISH_TYPES[data.testType] ||
        (doc.englishAttemptId && doc.englishAttemptId !== current.id))
    )
      R.fail(
        "documentIds",
        "This evidence belongs to a different English qualification",
      );
    if (kind === "qualifications" && !R.ACADEMIC_TYPES.includes(doc.type))
      R.fail("documentIds", "Select academic evidence");
  }
  let duplicate = false;
  if (kind === "qualifications")
    duplicate = !!(await prisma.qualification.findFirst({
      where: {
        studentId,
        tenantId: student.tenantId,
        archivedAt: null,
        ...(body.id ? { id: { not: body.id } } : {}),
        level: data.level,
        institution: data.institution,
        country: data.country,
        result: data.result,
        gradingScale: data.gradingScale,
        completionYear: data.completionYear,
      },
    }));
  try {
    return await prisma.$transaction(async (tx) => {
      const row = body.id
        ? await tx[model].update({
            where: { id: body.id, version: body.version },
            data: { ...data, version: { increment: 1 } },
          })
        : await tx[model].create({
            data: {
              ...data,
              studentId,
              tenantId: student.tenantId,
              requestKey,
            },
          });
      if (kind === "english" && data.documentIds.length)
        await tx.document.updateMany({
          where: {
            id: { in: data.documentIds },
            studentId,
            tenantId: student.tenantId,
            OR: [{ englishAttemptId: null }, { englishAttemptId: row.id }],
          },
          data: { englishAttemptId: row.id },
        });
      await tx.activityLog.create({
        data: {
          tenantId: student.tenantId,
          userId: actor.id,
          entity: "Student",
          entityId: studentId,
          action: "EDUCATION_SAVED",
          newValue: { kind, recordId: row.id, version: row.version },
        },
      });
      return {
        ...row,
        duplicateWarning: duplicate
          ? "An identical academic record exists. Review whether both are needed."
          : null,
      };
    });
  } catch (e) {
    if (requestKey && e.code === "P2002") {
      const row = await prisma[model].findUnique({ where: { requestKey } });
      if (row) return row;
    }
    throw e;
  }
}
async function archive(actor, tenantId, studentId, kind, id, version) {
  const student = await access.student(actor, tenantId, studentId);
  const model = kind === "qualifications" ? "qualification" : "englishAttempt";
  const current = await prisma[model].findFirst({
    where: { id, studentId, tenantId: student.tenantId },
  });
  if (!current) access.fail();
  if (current.archivedAt) return current;
  require("../workspace/workspace.service").assertRevision(
    current.version,
    version,
  );
  return prisma.$transaction(async (tx) => {
    const row = await tx[model].update({
      where: { id, version },
      data: { archivedAt: new Date(), version: { increment: 1 } },
    });
    await tx.activityLog.create({
      data: {
        tenantId: student.tenantId,
        userId: actor.id,
        entity: "Student",
        entityId: studentId,
        action: "EDUCATION_ARCHIVED",
        newValue: { kind, recordId: id },
      },
    });
    return row;
  });
}
module.exports = { save, archive, cleanRecord, grade, checkScore };
