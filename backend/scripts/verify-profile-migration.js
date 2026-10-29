// Creates a new, uniquely named disposable database on the local validation cluster only.
const { PrismaClient } = require("@prisma/client");
const { execFileSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const assert = require("node:assert/strict");
const supplied = new URL(process.env.DATABASE_URL || "");
assert.equal(supplied.hostname, "127.0.0.1");
assert.equal(supplied.port, "55439");
assert.equal(supplied.pathname, "/mashroute_test");
const database = `mashroute_profile_migration_${Date.now()}`;
const adminUrl = new URL(supplied);
adminUrl.pathname = "/postgres";
const target = new URL(supplied);
target.pathname = "/" + database;
const admin = new PrismaClient({ datasources: { db: { url: adminUrl.href } } }),
  db = new PrismaClient({ datasources: { db: { url: target.href } } });
const cwd = path.resolve(__dirname, ".."),
  cli = require.resolve("prisma/build/index.js");
const execute = (file) =>
  execFileSync(
    process.execPath,
    [cli, "db", "execute", "--file", file, "--url", target.href],
    { cwd, encoding: "utf8" },
  );
const runBackfill = (name) =>
  JSON.parse(
    execFileSync(process.execPath, [`scripts/${name}`, "--apply"], {
      cwd,
      env: { ...process.env, DATABASE_URL: target.href },
      encoding: "utf8",
    })
      .trim()
      .split("\n")
      .at(-1),
  );
async function main() {
  await admin.$executeRawUnsafe(`CREATE DATABASE "${database}"`);
  execute("prisma/bootstrap/20260816-baseline.sql");
  for (const name of fs
    .readdirSync(path.join(cwd, "prisma/migrations"))
    .filter((n) => n >= "20261029000000" && n < "20261029070000")
    .sort())
    execute(`prisma/migrations/${name}/migration.sql`);
  await db.$executeRawUnsafe(
    `INSERT INTO "Tenant" (id,name,slug,email,"updatedAt") VALUES ('migration-tenant','Migration Fixture','migration-fixture','fixture@example.invalid',NOW())`,
  );
  await db.$executeRawUnsafe(
    `INSERT INTO "Student" (id,"tenantId","fullName","dateOfBirth",address,city,country,"sponsorName","sscGrade","sscYear","sscInstitution",profile,"updatedAt","sourceType") VALUES ('migration-student','migration-tenant','Single Original Name','2000-01-02 12:34:00','Unmapped original address','Unmapped original city','Unknown original country','Original Sponsor','A* A B',2015,'Original College','{"relationship":"University friend","fundingSource":"Original funding","formStep":6,"guardianPhone":"legacy-phone"}',NOW(),'DIRECT_STUDENT')`,
  );
  await db.$executeRawUnsafe(
    `INSERT INTO "Qualification" (id,"tenantId","studentId",level,name,result,"gradingScale","documentIds","updatedAt") VALUES ('migration-qualification','migration-tenant','migration-student','LEGACY_LEVEL','Original Qualification','88%','PERCENT','["migration-document"]',NOW())`,
  );
  await db.$executeRawUnsafe(
    `INSERT INTO "EnglishAttempt" (id,"tenantId","studentId","testType","overallScore","expiresAt","updatedAt") VALUES ('migration-english','migration-tenant','migration-student','IELTS','7.5','2020-03-04 15:16:17',NOW())`,
  );
  await db.$executeRawUnsafe(
    `INSERT INTO "Document" (id,"tenantId","studentId",type,"originalName","fileName","fileUrl","updatedAt") VALUES ('migration-document','migration-tenant','migration-student','TRANSCRIPT','original.pdf','original.pdf','/uploads/original.pdf',NOW())`,
  );
  await db.$executeRawUnsafe(
    `INSERT INTO "University" (id,name,country,"updatedAt") VALUES ('migration-university','Synthetic University','Malaysia',NOW())`,
  );
  await db.$executeRawUnsafe(
    `INSERT INTO "Application" (id,"tenantId","studentId","universityId","referenceNo","qualificationIds","updatedAt") VALUES ('migration-application','migration-tenant','migration-student','migration-university','MIGRATION-ONLY','["migration-qualification"]',NOW())`,
  );
  await db.$executeRawUnsafe(
    `INSERT INTO "SubmissionVersion" (id,"tenantId","applicationId",version,snapshot,declaration,channel,reference,"evidenceDocumentId","submittedAt","recordedById") VALUES ('migration-submission','migration-tenant','migration-application',1,'{"immutable":"original","qualificationIds":["migration-qualification"]}','Test declaration','Test','TEST','migration-document',NOW(),'synthetic-reviewer')`,
  );
  const snapshot = await db.$queryRawUnsafe(
    'SELECT snapshot FROM "SubmissionVersion"',
  );
  execute(
    "prisma/migrations/20261029070000_six_step_student_profile/migration.sql",
  );
  execute("prisma/migrations/20261029080000_document_review_history/migration.sql");
  const education = runBackfill("backfill-education.js"),
    first = runBackfill("backfill-six-step-profile.js"),
    repeat = runBackfill("backfill-six-step-profile.js");
  const s = await db.student.findUnique({ where: { id: "migration-student" } });
  assert.equal(s.fullName, "Single Original Name");
  assert.equal(s.givenName, null);
  assert.equal(s.surname, null);
  assert.equal(s.companyRelationship, null);
  assert.equal(s.legacyProfile.unmappedRelationship, "University friend");
  assert.equal(s.profile.fundingSource, "Original funding");
  assert.equal(s.sponsorName, "Original Sponsor");
  assert.equal(s.guardianContact.phone, "legacy-phone");
  assert.equal(
    s.addresses.studentCurrent.legacyText,
    "Unmapped original address",
  );
  assert.equal(s.addresses.studentCurrent.countryCode, "");
  assert.equal(s.dateOfBirth.toISOString(), "2000-01-02T00:00:00.000Z");
  assert.ok(s.legacyProfile.dateOfBirthTimestamp.includes("12:34"));
  assert.equal(s.profile.formStep, 5);
  const q = await db.qualification.findUnique({
    where: { id: "migration-qualification" },
  });
  assert.equal(q.result, "88%");
  assert.equal(q.gradingScale, "PERCENT");
  assert.equal(q.level, "LEGACY_LEVEL");
  assert.equal(
    (await db.document.findUnique({ where: { id: "migration-document" } }))
      .qualificationId,
    q.id,
  );
  assert.equal(
    (
      await db.qualification.findUnique({
        where: { legacyKey: "migration-student:ssc" },
      })
    ).result,
    "A* A B",
  );
  assert.equal(
    (
      await db.englishAttempt.findUnique({ where: { id: "migration-english" } })
    ).expiresAt.toISOString(),
    "2020-03-04T00:00:00.000Z",
  );
  const app = await db.application.findUnique({
    where: { id: "migration-application" },
  });
  assert.deepEqual(app.qualificationIds, ["migration-qualification"]);
  assert.equal(app.studentId, s.id);
  assert.deepEqual(
    (
      await db.submissionVersion.findUnique({
        where: { id: "migration-submission" },
      })
    ).snapshot,
    snapshot[0].snapshot,
  );
  assert.equal(repeat.studentsToBackfill, 0);
  const drift = execFileSync(
    process.execPath,
    [
      cli,
      "migrate",
      "diff",
      "--from-url",
      target.href,
      "--to-schema-datamodel",
      "prisma/schema.prisma",
      "--exit-code",
    ],
    { cwd, encoding: "utf8" },
  ).trim();
  console.log(
    JSON.stringify({
      database,
      migration: "PASS",
      preservation: "PASS",
      education,
      first,
      repeat,
      schemaDrift: drift,
    }),
  );
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
    await admin.$disconnect();
  });
