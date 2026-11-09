const STAGES = [
  "DRAFT",
  "INTERNAL_REVIEW",
  "ACTION_REQUIRED",
  "READY_TO_SUBMIT",
  "SUBMITTED_TO_UNIVERSITY",
  "UNDER_UNIVERSITY_REVIEW",
  "CONDITIONAL_OFFER",
  "FULL_OFFER_ISSUED",
  "OFFER_ACCEPTED",
  "OFFER_DECLINED",
  "REJECTED",
  "WITHDRAWN",
  "DEFERRED",
];
const TRANSITIONS = {
  DRAFT: ["INTERNAL_REVIEW", "WITHDRAWN"],
  ACTION_REQUIRED: ["INTERNAL_REVIEW", "WITHDRAWN"],
  INTERNAL_REVIEW: ["ACTION_REQUIRED", "READY_TO_SUBMIT", "REJECTED", "WITHDRAWN"],
  READY_TO_SUBMIT: ["ACTION_REQUIRED", "SUBMITTED_TO_UNIVERSITY", "WITHDRAWN"],
  SUBMITTED_TO_UNIVERSITY: [
    "ACTION_REQUIRED",
    "UNDER_UNIVERSITY_REVIEW",
    "CONDITIONAL_OFFER",
    "FULL_OFFER_ISSUED",
    "REJECTED",
    "WITHDRAWN",
    "DEFERRED",
  ],
  UNDER_UNIVERSITY_REVIEW: [
    "ACTION_REQUIRED",
    "CONDITIONAL_OFFER",
    "FULL_OFFER_ISSUED",
    "REJECTED",
    "WITHDRAWN",
    "DEFERRED",
  ],
  CONDITIONAL_OFFER: ["FULL_OFFER_ISSUED", "REJECTED", "WITHDRAWN", "DEFERRED"],
  FULL_OFFER_ISSUED: [
    "OFFER_ACCEPTED",
    "OFFER_DECLINED",
    "DEFERRED",
    "WITHDRAWN",
  ],
  OFFER_ACCEPTED: ["WITHDRAWN", "DEFERRED"],
  DEFERRED: ["DRAFT", "WITHDRAWN"],
};
const PROFILE_FIELDS = [
  "fullName",
  "passportNumber",
  "dateOfBirth",
  "nationality",
  "email",
  "phone",
  "address",
  "country",
  "profile.passportCountry",
  "profile.passportIssuedAt",
  "profile.passportExpiresAt",
  "profile.permanentAddress",
  "profile.guardianName",
  "profile.fundingSource",
];
function valueAt(record, key) {
  return key.split(".").reduce((v, part) => v?.[part], record);
}
function completion(student, documents = [], englishAttempts = []) {
  return require("../students/profileRules").profileCompletion(
    student,
    documents,
    englishAttempts,
  );
}
function readiness(
  {
    application,
    student,
    requirements,
    qualifications = [],
    englishAttempts = [],
    documents = [],
    reviews = [],
    intake,
    exceptionApproved = false,
  },
  now = new Date(),
) {
  const missing = [];
  const review = [];
  // A tenant admin can review an application directly. A saved university
  // checklist adds checks when selected; configuring one is not a prerequisite.
  const rules = requirements?.rules || {};
  for (const key of rules.profileFields || [])
    if (!valueAt(student, key))
      missing.push(`Complete ${key.replace("profile.", "")}.`);
  if (
    student.profile?.passportExpiresAt &&
    String(student.profile.passportExpiresAt).slice(0, 10) <
      now.toISOString().slice(0, 10)
  )
    missing.push(
      "Passport has expired. Record its renewal in the master profile.",
    );
  if (!application.universityId || !application.program)
    missing.push("Select a university and programme.");
  if (intake) {
    if (
      !intake.isActive ||
      ["CANCELLED", "COMPLETED", "DRAFT"].includes(intake.status) ||
      (["CLOSED", "FULL"].includes(intake.status) && !exceptionApproved)
    )
      missing.push("Selected intake is unavailable.");
    if (
      intake.internationalApplicationDeadline &&
      new Date(intake.internationalApplicationDeadline) < now &&
      !exceptionApproved
    )
      missing.push(
        "Intake deadline has passed; an approved exception is required.",
      );
    if (intake.availableSeats === 0 && !exceptionApproved)
      missing.push("Selected intake has no available seats.");
  } else if (rules.requireIntake) missing.push("Select an intake.");
  if (rules.deadline && new Date(rules.deadline) < now && !exceptionApproved)
    missing.push("Requirement submission deadline has passed.");
  if (rules.qualificationRequired && !qualifications.length)
    missing.push("Select an academic qualification.");
  if (
    rules.academicLevels?.length &&
    !qualifications.some((q) => rules.academicLevels.includes(q.level))
  )
    review.push(
      "Selected qualifications need review against the required education levels: " +
        rules.academicLevels.join(", ") +
        ".",
    );
  if (rules.academicMinimum !== undefined && rules.academicMinimum !== "") {
    const comparable = qualifications.filter(
      (q) =>
        q.gradingScale === rules.academicGradingScale &&
        q.result &&
        Number.isFinite(Number(q.result)),
    );
    if (
      !comparable.some((q) => Number(q.result) >= Number(rules.academicMinimum))
    )
      review.push(
        "Academic result requires admissions review against " +
          rules.academicMinimum +
          " on the " +
          rules.academicGradingScale +
          " grading scale.",
      );
  }
  for (const check of rules.reviewRequirements || [])
    review.push("Admissions assessment: " + check);
  for (const q of qualifications)
    if (q.status === "PENDING")
      (rules.allowPendingResults ? review : missing).push(
        `Pending academic results: ${q.name}.`,
      );
  if (
    rules.englishRequired &&
    !englishAttempts.some((e) => e.testType !== "NONE")
  )
    missing.push(
      "Select English qualification or an approved conditional pathway.",
    );
  for (const e of englishAttempts) {
    if (
      e.testType === "TOEFL" &&
      rules.englishMinimum &&
      (!rules.englishScoreScale || rules.englishScoreScale !== e.scoreScale)
    )
      review.push(
        "Confirm the TOEFL score scale against the university requirement; scales are not converted automatically.",
      );
    if (e.status === "PENDING")
      (rules.allowPendingEnglish ? review : missing).push(
        `Pending English evidence: ${e.testType}.`,
      );
    if (
      e.expiresAt &&
      new Date(e.expiresAt).toISOString().slice(0, 10) <
        now.toISOString().slice(0, 10)
    )
      missing.push(`English evidence expired: ${e.testType}.`);
    if (
      rules.englishMinimum &&
      e.overallScore &&
      Number(e.overallScore) < Number(rules.englishMinimum)
    )
      review.push("English score requires admissions review.");
  }
  for (const type of rules.documentTypes || []) {
    const candidates = documents.filter(
      (d) =>
        d.type === type &&
        d.isActive &&
        !d.deletedAt &&
        (!d.applicationId || d.applicationId === application.id),
    );
    if (!candidates.length) {
      missing.push(`Upload ${type.replaceAll("_", " ")}.`);
      continue;
    }
    const accepted = candidates.some(
      (d) =>
        reviews
          .filter((r) => r.documentId === d.id)
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]
          ?.status === "ACCEPTED",
    );
    if (!accepted)
      missing.push(
        `Application review required for ${type.replaceAll("_", " ")}.`,
      );
  }
  return {
    state: missing.length
      ? "ACTION_REQUIRED"
      : review.length
        ? "NEEDS_ADMISSIONS_REVIEW"
        : "READY_FOR_INTERNAL_REVIEW",
    missing,
    review,
    requirementVersion: requirements?.version || null,
  };
}
function assertTransition(from, to) {
  if (!TRANSITIONS[from]?.includes(to))
    throw { statusCode: 409, message: `Cannot move ${from} to ${to}` };
}
module.exports = {
  STAGES,
  TRANSITIONS,
  PROFILE_FIELDS,
  completion,
  readiness,
  assertTransition,
};
