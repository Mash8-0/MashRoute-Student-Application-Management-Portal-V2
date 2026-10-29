// Resumable additive backfill. Run backfill-education.js first. Default is read-only.
require("dotenv").config();
const prisma = require("../src/config/database");
const { countries } = require("../src/modules/students/locations");
const { RELATIONSHIPS } = require("../src/modules/students/profileRules");
const apply = process.argv.includes("--apply");
async function main() {
  const catalog = await countries();
  let cursor,
    planned = 0,
    scanned = 0;
  while (true) {
    const rows = await prisma.student.findMany({
      take: 100,
      orderBy: { id: "asc" },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    if (!rows.length) break;
    for (const s of rows) {
      scanned++;
      if (s.legacyProfile?.sixStepBackfilledAt) continue;
      planned++;
      const p = s.profile || {},
        legacy = {
          ...s.legacyProfile,
          sixStepBackfilledAt: new Date().toISOString(),
        };
      const relation =
        p.companyRelationship || p.relationWithCompany || p.relationship;
      let companyRelationship = s.companyRelationship;
      if (relation && !companyRelationship) {
        const key = String(relation).trim().toUpperCase().replace(/\s+/g, "_");
        if (Object.hasOwn(RELATIONSHIPS, key)) companyRelationship = key;
        else legacy.unmappedRelationship = relation;
        legacy.originalRelationship = relation;
      }
      const country = catalog.find((c) =>
        [c.name, c.iso2, c.iso3].some(
          (v) =>
            v?.toLowerCase() ===
            String(s.country || "")
              .trim()
              .toLowerCase(),
        ),
      );
      const addresses = { ...s.addresses };
      const currentText = p.currentAddress || s.address;
      if (!addresses.studentCurrent && (currentText || s.city || s.country))
        addresses.studentCurrent = {
          line1: currentText || "",
          legacyText: currentText || "",
          countryCode: country?.iso2 || "",
          countryName: country?.name || s.country || "",
          cityName: s.city || "",
          manualCity: !!s.city,
        };
      if (!addresses.studentPermanent && p.permanentAddress)
        addresses.studentPermanent = {
          line1: p.permanentAddress,
          legacyText: p.permanentAddress,
        };
      const guardianContact = { ...s.guardianContact };
      if (!guardianContact.phone && p.guardianPhone)
        guardianContact.phone = p.guardianPhone;
      const profile = {
        ...p,
        formSchemaVersion: 2,
        formStep:
          p.formSchemaVersion === 2
            ? Math.max(0, Math.min(5, p.formStep || 0))
            : { 0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 5 }[p.formStep] || 0,
      };
      if (!p.formSchemaVersion) legacy.originalFormStep = p.formStep ?? null;
      if (apply)
        await prisma.$transaction(async (tx) => {
          const latest = await tx.student.findUnique({ where: { id: s.id } });
          if (latest.legacyProfile?.sixStepBackfilledAt) return;
          await tx.student.update({
            where: { id: s.id, revision: s.revision },
            data: {
              companyRelationship,
              addresses,
              guardianContact,
              profile,
              legacyProfile: legacy,
              revision: { increment: 1 },
            },
          });
          const quals = await tx.qualification.findMany({
            where: { studentId: s.id },
          });
          for (const q of quals) {
            const original = q.gradingScale;
            const normalized = String(original || "")
              .trim()
              .toUpperCase();
            const mapped = ["4", "4.00", "CGPA 4.00", "CGPA_4"].includes(
              normalized,
            )
              ? "CGPA_4"
              : ["5", "5.00", "GPA 5.00", "GPA_5"].includes(normalized)
                ? "GPA_5"
                : original;
            await tx.qualification.update({
              where: { id: q.id },
              data: {
                gradingScale: mapped,
                legacyData: {
                  ...q.legacyData,
                  originalGrade: q.result,
                  originalGradingScale: original,
                  originalLevel: q.level,
                },
              },
            });
          }
          // Only existing explicit evidence references are linked. Matching file types alone is not proof of association.
          const english = await tx.englishAttempt.findMany({
            where: { studentId: s.id },
          });
          for (const e of english)
            for (const documentId of e.documentIds || [])
              await tx.document.updateMany({
                where: {
                  id: documentId,
                  tenantId: s.tenantId,
                  studentId: s.id,
                  englishAttemptId: null,
                },
                data: { englishAttemptId: e.id },
              });
          for (const q of quals)
            for (const documentId of q.documentIds || [])
              await tx.document.updateMany({
                where: {
                  id: documentId,
                  tenantId: s.tenantId,
                  studentId: s.id,
                  qualificationId: null,
                },
                data: { qualificationId: q.id },
              });
        });
    }
    cursor = rows.at(-1).id;
  }
  console.log(
    JSON.stringify({
      mode: apply ? "APPLIED" : "DRY_RUN",
      scanned,
      studentsToBackfill: planned,
      namesSplit: false,
      datesInferred: false,
      countryGuesses: false,
    }),
  );
}
main()
  .catch((e) => {
    console.error(
      "Profile backfill failed. Resume after resolving the reported code:",
      e.code || e.statusCode || "BACKFILL_ERROR",
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
