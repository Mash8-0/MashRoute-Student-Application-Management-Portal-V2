// Idempotent, batched backfill. Default is a read-only plan.
require("dotenv").config();
const prisma = require("../src/config/database");
const apply = process.argv.includes("--apply");
async function main() {
  let cursor;
  let planned = 0;
  let students = 0;
  while (true) {
    const rows = await prisma.student.findMany({
      take: 100,
      orderBy: { id: "asc" },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    if (!rows.length) break;
    for (const s of rows) {
      students++;
      for (const prefix of ["ssc", "hsc", "diploma", "bachelor", "masters"]) {
        if (
          !s[`${prefix}Institution`] &&
          !s[`${prefix}Grade`] &&
          !s[`${prefix}Year`]
        )
          continue;
        const legacyKey = `${s.id}:${prefix}`;
        if (await prisma.qualification.findUnique({ where: { legacyKey } }))
          continue;
        planned++;
        if (apply)
          await prisma.qualification.upsert({
            where: { legacyKey },
            update: {},
            create: {
              legacyKey,
              tenantId: s.tenantId,
              studentId: s.id,
              level: prefix.toUpperCase(),
              name: prefix.toUpperCase(),
              institution: s[`${prefix}Institution`],
              result: s[`${prefix}Grade`],
              completionYear: s[`${prefix}Year`],
              status: "COMPLETED",
            },
          });
      }
      for (const [flag, type, score, expiry] of [
        ["hasIELTS", "IELTS", "ieltsScore", "ieltsExpiry"],
        ["hasPTE", "PTE", "pteScore", "pteExpiry"],
        ["hasMOI", "MOI", null, null],
      ]) {
        if (!s[flag]) continue;
        const legacyKey = `${s.id}:${type}`;
        if (await prisma.englishAttempt.findUnique({ where: { legacyKey } }))
          continue;
        planned++;
        if (apply)
          await prisma.englishAttempt.upsert({
            where: { legacyKey },
            update: {},
            create: {
              legacyKey,
              tenantId: s.tenantId,
              studentId: s.id,
              testType: type,
              overallScore: score && s[score] != null ? String(s[score]) : null,
              expiresAt: expiry ? s[expiry] : null,
              status: "COMPLETED",
            },
          });
      }
    }
    cursor = rows.at(-1).id;
  }
  console.log(
    JSON.stringify({
      mode: apply ? "APPLIED" : "DRY_RUN",
      students,
      educationRecords: planned,
      historicalConsentInferred: false,
      submissionsInferred: false,
    }),
  );
}
main()
  .catch(() => {
    console.error(
      "Backfill failed; safe to resume after inspecting database availability",
    );
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
