const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../src/modules/students/profileRules");
const records = require("../src/modules/students/records.service");
const { cleanFields } = require("../src/modules/students/profile.service");
test("date-only validation rejects impossible/future dates and preserves UTC calendar dates", () => {
  assert.equal(R.dateOnly("2001-03-01", "dob"), "2001-03-01");
  assert.equal(
    R.dateOnly(new Date("2001-03-01T00:00:00.000Z"), "dob"),
    "2001-03-01",
  );
  for (const v of ["2026-02-30", "01/02/2020", "2035-01-01"])
    assert.throws(() => R.dateOnly(v, "dob", true));
});
test("all address links are one-way, resolved from current sources without contact copying", () => {
  const a = R.resolveAddresses(
    { studentCurrent: { line1: "One" }, guardianCurrent: { line1: "Old" } },
    { studentPermanent: true, guardianCurrent: true, guardianPermanent: true },
  );
  assert.equal(a.studentPermanent.line1, "One");
  assert.equal(a.guardianPermanent.line1, "One");
  const b = R.resolveAddresses(
    { ...a, studentCurrent: { line1: "Two" } },
    { studentPermanent: false, guardianCurrent: true, guardianPermanent: true },
  );
  assert.equal(b.studentPermanent.line1, "One");
  assert.equal(b.guardianCurrent.line1, "Two");
  assert.notEqual(b.studentCurrent, b.guardianCurrent);
});
test("numeric and original academic grades remain distinct with preserved precision", () => {
  assert.equal(
    records.grade({ result: "3.875", gradingScale: "CGPA_4" }).result,
    "3.875",
  );
  assert.equal(records.grade({ result: "A* A B" }).result, "A* A B");
  for (const result of ["-1", "4.01", "A"])
    assert.throws(() => records.grade({ result, gradingScale: "CGPA_4" }));
  assert.throws(() => records.grade({ result: "8", gradingScale: "GPA_10" }));
  assert.equal(
    records.grade(
      { result: "88%", gradingScale: "PERCENT" },
      { gradingScale: "PERCENT" },
    ).result,
    "88%",
  );
});
test("English types clear hidden values and pending results allow unknown data", async () => {
  for (const type of ["MOI", "NONE"]) {
    const row = await records.cleanRecord("english", {
      testType: type,
      overallScore: "bad",
      testMode: "bad",
      publishedAt: "bad",
      componentScores: { reading: 999 },
    });
    assert.equal(row.overallScore, null);
    assert.equal(row.publishedAt, null);
    assert.deepEqual(row.componentScores, {});
  }
  const pending = await records.cleanRecord("english", {
    testType: "IELTS",
    status: "PENDING",
  });
  assert.equal(pending.overallScore, null);
  await assert.rejects(
    records.cleanRecord("english", { testType: "IELTS", status: "COMPLETED" }),
  );
  await assert.rejects(
    records.cleanRecord("english", {
      testType: "IELTS",
      status: "PENDING",
      overallScore: "10",
    }),
  );
  await assert.rejects(
    records.cleanRecord("english", {
      testType: "PTE",
      status: "PENDING",
      overallScore: "6",
    }),
  );
  await assert.rejects(
    records.cleanRecord("english", {
      testType: "DUOLINGO",
      status: "PENDING",
      overallScore: "123",
    }),
  );
  await assert.rejects(
    records.cleanRecord("english", {
      testType: "TOEFL",
      status: "PENDING",
      scoreScale: "TOEFL_IBT_6",
      overallScore: "100",
    }),
  );
  assert.equal(
    (
      await records.cleanRecord("english", {
        testType: "TOEFL",
        status: "PENDING",
        scoreScale: "TOEFL_IBT_120",
        overallScore: "100",
      })
    ).overallScore,
    "100",
  );
});
test("optional contacts validate without assuming WhatsApp or changing existing legacy numbers", async () => {
  const row = await cleanFields({
    phone: "+60 12-345 6789",
    whatsapp: "+60198765432",
    guardianContact: { email: "guardian@example.com" },
  });
  assert.equal(row.phone, "+60123456789");
  assert.notEqual(row.phone, row.whatsapp);
  assert.equal(row.guardianContact.phone, undefined);
  await assert.rejects(cleanFields({ guardianContact: { phone: "123" } }));
  assert.equal(
    (await cleanFields({ phone: "legacy 123" }, { phone: "legacy 123" })).phone,
    "legacy 123",
  );
});
test("profile completion requires four uploaded groups and only the selected English evidence", () => {
  const s = { fullName: "Sample", sourceType: "DIRECT_STUDENT" };
  assert.equal(R.profileCompletion(s).issues.length, 4);
  const docs = ["PASSPORT", "PASSPORT_FULL_SCAN", "PHOTO", "TRANSCRIPT"].map(
    (type, i) => ({
      id: `d${i}`,
      type,
      isActive: true,
      status: "UPLOADED",
      fileUrl: "private",
    }),
  );
  assert.equal(R.profileCompletion(s, docs).isComplete, true);
  const selected = { id: "ielts", testType: "IELTS", status: "COMPLETED" };
  s.selectedEnglishAttemptId = "ielts";
  assert.equal(
    R.profileCompletion(
      s,
      [
        ...docs,
        {
          type: "IELTS_CERTIFICATE",
          englishAttemptId: "old",
          isActive: true,
          status: "VERIFIED",
          fileUrl: "private",
        },
      ],
      [selected],
    ).isComplete,
    false,
  );
  assert.equal(
    R.profileCompletion(s, docs, [{ ...selected, status: "PENDING" }])
      .isComplete,
    true,
  );
  assert.equal(
    R.profileCompletion(s, docs, [{ ...selected, testType: "NONE" }])
      .isComplete,
    true,
  );
  assert.equal(
    R.profileCompletion(
      s,
      docs.map((d) => ({ ...d, status: "PENDING" })),
      [],
    ).isComplete,
    false,
  );
});
