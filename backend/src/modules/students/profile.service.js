const prisma = require("../../config/database");
const access = require("../../security/access");
const R = require("./profileRules");
const locations = require("./locations");
async function cleanFields(data, current = {}) {
  const clean = {};
  for (const key of [
    "givenName",
    "surname",
    "nationality",
    "sponsorName",
    "sponsorContact",
    "emergencyContact",
  ])
    if (data[key] !== undefined) clean[key] = R.str(data[key], 300);
  if (data.companyRelationship !== undefined) {
    const v = data.companyRelationship || null;
    if (v && !Object.hasOwn(R.RELATIONSHIPS, v))
      R.fail("companyRelationship", "Select a supported relationship");
    clean.companyRelationship = v;
  }
  if (data.email !== undefined)
    clean.email = R.email(data.email, "email", current.email);
  for (const key of ["phone", "whatsapp", "emergencyPhone"])
    if (data[key] !== undefined)
      clean[key] = R.phone(data[key], key, current[key]);
  if (data.dateOfBirth !== undefined) {
    const d = R.dateOnly(data.dateOfBirth, "dateOfBirth", true);
    clean.dateOfBirth = d ? new Date(d) : null;
  }
  if (data.passportNumber !== undefined) {
    clean.passportNumber = R.str(data.passportNumber, 80);
    clean.passportNumberNormalized =
      clean.passportNumber?.toUpperCase().replace(/[^A-Z0-9]/g, "") || null;
  }
  if (data.nationalityCode !== undefined) {
    clean.nationalityCode = data.nationalityCode || null;
    if (clean.nationalityCode) {
      const c = (await locations.countries()).find(
        (c) => c.iso2 === clean.nationalityCode,
      );
      if (!c) R.fail("nationalityCode", "Select a nationality");
      clean.nationality = R.str(c.nationality) || c.name;
    }
  }
  if (data.profile !== undefined) {
    const p = { ...(current.profile || {}) };
    for (const key of [
      "passportCountry",
      "passportCountryCode",
      "guardianName",
      "guardianPhone",
      "preferredLanguage",
    ])
      if (data.profile[key] !== undefined) p[key] = R.str(data.profile[key]);
    if (p.passportCountryCode) {
      const c = (await locations.countries()).find(
        (c) => c.iso2 === p.passportCountryCode,
      );
      if (!c)
        R.fail(
          "profile.passportCountryCode",
          "Select a passport issuing country",
        );
      p.passportCountry = c.name;
    }
    for (const key of ["passportIssuedAt", "passportExpiresAt"])
      if (data.profile[key] !== undefined)
        p[key] = R.dateOnly(
          data.profile[key],
          `profile.${key}`,
          key === "passportIssuedAt",
        );
    if (
      p.passportIssuedAt &&
      p.passportExpiresAt &&
      p.passportExpiresAt <= p.passportIssuedAt
    )
      R.fail(
        "profile.passportExpiresAt",
        "Passport expiry must follow the issuing date",
      );
    p.formStep = Math.max(
      0,
      Math.min(5, Number(data.profile.formStep ?? p.formStep) || 0),
    );
    p.formSchemaVersion = 2;
    if (data.profile.formDrafts !== undefined) {
      if (
        !data.profile.formDrafts ||
        Array.isArray(data.profile.formDrafts) ||
        JSON.stringify(data.profile.formDrafts).length > 20000
      )
        R.fail("profile.formDrafts", "Invalid record drafts");
      p.formDrafts = JSON.parse(JSON.stringify(data.profile.formDrafts));
    }
    clean.profile = p;
  }
  if (data.guardianContact !== undefined) {
    const g = { ...(current.guardianContact || {}) };
    for (const key of ["email", "phone", "whatsapp"])
      if (data.guardianContact[key] !== undefined)
        g[key] =
          key === "email"
            ? R.email(
                data.guardianContact[key],
                `guardianContact.${key}`,
                g[key],
              )
            : R.phone(
                data.guardianContact[key],
                `guardianContact.${key}`,
                g[key],
              );
    clean.guardianContact = g;
  }
  if (data.addresses !== undefined || data.addressLinks !== undefined) {
    const links = {
      ...(current.addressLinks || {}),
      ...(data.addressLinks || {}),
    };
    clean.addressLinks = links;
    clean.addresses = await locations.cleanAddresses(
      { ...current.addresses, ...data.addresses },
      links,
      current.addresses || {},
    );
    // Keep established exports and application checks aligned with the structured address.
    const currentAddress = clean.addresses.studentCurrent || {};
    const permanentAddress = clean.addresses.studentPermanent || {};
    clean.address = currentAddress.line1 || currentAddress.legacyText || null;
    clean.city = currentAddress.cityName || null;
    clean.country = currentAddress.countryName || null;
    clean.profile = {
      ...(clean.profile || current.profile || {}),
      currentAddress: clean.address,
      permanentAddress:
        [
          permanentAddress.line1,
          permanentAddress.cityName,
          permanentAddress.regionName,
          permanentAddress.postcode,
          permanentAddress.countryName,
        ]
          .filter(Boolean)
          .join(", ") ||
        permanentAddress.legacyText ||
        null,
    };
  }
  if (data.selectedEnglishAttemptId !== undefined) {
    clean.selectedEnglishAttemptId = data.selectedEnglishAttemptId || null;
    if (clean.selectedEnglishAttemptId) {
      const row = await prisma.englishAttempt.findFirst({
        where: {
          id: clean.selectedEnglishAttemptId,
          studentId: current.id || "__new__",
          tenantId: current.tenantId,
          archivedAt: null,
        },
      });
      if (!row)
        R.fail(
          "selectedEnglishAttemptId",
          "Select an active English qualification belonging to this student",
        );
    }
  }
  return clean;
}
async function review(actor, tenantId, id, db = prisma) {
  const student = await access.student(actor, tenantId, id, db);
  const [documents, qualifications, englishAttempts] = await Promise.all([
    db.document.findMany({
      where: {
        studentId: id,
        tenantId: student.tenantId,
        deletedAt: null,
        OR: [
          { applicationId: null },
          { application: access.applicationScope(actor) },
        ],
      },
      orderBy: { createdAt: "desc" },
      include: {
        reviews: {
          where: { applicationId: null },
          orderBy: { createdAt: "desc" },
        },
      },
    }),
    db.qualification.findMany({
      where: { studentId: id, tenantId: student.tenantId, archivedAt: null },
      orderBy: { createdAt: "asc" },
    }),
    db.englishAttempt.findMany({
      where: { studentId: id, tenantId: student.tenantId, archivedAt: null },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return {
    student,
    documents,
    qualifications,
    englishAttempts,
    completion: R.profileCompletion(student, documents, englishAttempts),
  };
}
async function completeOnce(actor, tenantId, id, body) {
  return prisma.$transaction(
    async (tx) => {
      const context = await review(actor, tenantId, id, tx);
      require("../workspace/workspace.service").assertRevision(
        context.student.revision,
        body.revision,
      );
      if (!context.completion.isComplete)
        throw {
          statusCode: 422,
          message:
            "Complete the listed requirements before completing this profile",
          issues: context.completion.issues,
        };
      // Validate current editable data too, without requiring optional or hidden fields.
      await cleanFields(context.student, context.student);
      const student = await tx.student.update({
        where: { id, revision: body.revision },
        data: { profileCompletedAt: new Date(), revision: { increment: 1 } },
      });
      await tx.activityLog.create({
        data: {
          tenantId: student.tenantId,
          userId: actor.id,
          entity: "Student",
          entityId: id,
          action: "PROFILE_COMPLETED",
          newValue: { revision: student.revision },
        },
      });
      await tx.paymentWorkflowTask.updateMany({
        where: { studentId: id, taskType: "PROFILE_REVIEW", status: "PENDING" },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          completedById: actor.id,
        },
      });
      return student;
    },
    { isolationLevel: "Serializable" },
  );
}
async function complete(actor, tenantId, id, body) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await completeOnce(actor, tenantId, id, body);
    } catch (error) {
      if (error.code !== "P2034" || attempt === 2) throw error;
      // PostgreSQL rolled back this attempt. Revalidate ownership, revision and
      // current requirements in a fresh transaction before retrying.
      await new Promise((resolve) => setTimeout(resolve, 25 * (attempt + 1)));
    }
  }
}
module.exports = { cleanFields, review, complete };
