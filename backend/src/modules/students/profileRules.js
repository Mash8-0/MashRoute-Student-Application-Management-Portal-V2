const { parsePhoneNumberFromString } = require("libphonenumber-js/max");
const RELATIONSHIPS = {
  STAFF: "Staff",
  AGENT: "Agent",
  REFERRAL_PARTNER: "Referral Partner",
  PARTNER: "Partner",
};
const LEVELS = {
  O_LEVEL: "O-LEVEL",
  A_LEVEL: "A-Level",
  SSC: "Secondary School Certificate",
  HSC: "Higher Secondary Certificate",
  DIPLOMA: "Diploma",
  BACHELOR: "Bachelor’s Degree",
  MASTERS: "Master’s Degree",
  PHD: "PhD / Doctorate Degree",
};
const GRADES = { CGPA_4: 4, GPA_5: 5 };
const TESTS = ["IELTS", "PTE", "TOEFL", "DUOLINGO", "MOI", "NONE", "OTHER"];
const SCORE_SCALES = {
  IELTS: { min: 0, max: 9, step: 0.5 },
  PTE: { min: 10, max: 90, step: 1 },
  DUOLINGO: { min: 10, max: 160, step: 5 },
  TOEFL_IBT_120: { min: 0, max: 120, step: 1, componentMax: 30 },
  TOEFL_IBT_6: { min: 1, max: 6, step: 0.5 },
};
const ACADEMIC_TYPES = [
  "ACADEMIC_DOCUMENTS",
  "SSC_CERTIFICATE",
  "HSC_CERTIFICATE",
  "DIPLOMA",
  "BACHELOR_DEGREE",
  "MASTERS_DEGREE",
  "TRANSCRIPT",
];
const ENGLISH_TYPES = {
  IELTS: "IELTS_CERTIFICATE",
  PTE: "PTE_CERTIFICATE",
  MOI: "MOI_CERTIFICATE",
  TOEFL: "ENGLISH_PROFICIENCY",
  DUOLINGO: "ENGLISH_PROFICIENCY",
  OTHER: "ENGLISH_PROFICIENCY",
};
const EXTRA_TYPES = {
  HEALTH_DECLARATION: "Health Declaration Form",
  STATEMENT_OF_PURPOSE: "Statement of Purpose (SOP)",
  UNIVERSITY_APPLICATION_FORM: "University Application Form",
  SIGNED_OFFER_LETTER: "Signed University Offer Letter",
  UNIVERSITY_RELEVANT_FORM: "University Relevant Form",
};
const ADDRESS_KEYS = [
  "studentCurrent",
  "studentPermanent",
  "guardianCurrent",
  "guardianPermanent",
];
const LINKS = {
  studentPermanent: "studentCurrent",
  guardianCurrent: "studentCurrent",
  guardianPermanent: "guardianCurrent",
};
const today = () => new Date().toISOString().slice(0, 10);
const str = (v, max = 2000) =>
  v == null ? null : String(v).trim().slice(0, max) || null;
const fail = (field, message) => {
  throw { statusCode: 400, field, errors: { [field]: message }, message };
};
function dateOnly(value, field, past = false) {
  if (!value) return null;
  const raw = value instanceof Date ? value.toISOString() : String(value);
  const day = /^\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?Z$/.test(raw)
    ? raw.slice(0, 10)
    : raw;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    fail(field, "Enter a valid calendar date");
  if (past && day > today()) fail(field, "This date cannot be in the future");
  return day;
}
function phone(value, field, previous) {
  const raw = str(value, 60);
  if (!raw || raw === previous) return raw;
  const parsed = raw.startsWith("+") && parsePhoneNumberFromString(raw);
  if (!parsed || !parsed.isValid())
    fail(
      field,
      "Enter a valid international number, including + and the country calling code",
    );
  return parsed.number;
}
function email(value, field, previous) {
  const raw = str(value, 254)?.toLowerCase() || null;
  if (raw && raw !== previous && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(raw))
    fail(field, "Enter a valid email address");
  return raw;
}
function resolveAddresses(addresses = {}, links = {}) {
  const resolved = Object.fromEntries(
    ADDRESS_KEYS.map((k) => [k, { ...(addresses[k] || {}) }]),
  );
  for (const [destination, source] of Object.entries(LINKS))
    if (links[destination]) resolved[destination] = { ...resolved[source] };
  return resolved;
}
function profileCompletion(student, documents = [], englishAttempts = []) {
  const issues = [];
  const add = (field, label, step) => issues.push({ field, label, step });
  if (!student.fullName?.trim()) add("fullName", "Enter Full Name", 0);
  if (!student.sourceType) add("sourceType", "Select Source", 0);
  const usable = documents.filter(
    (d) =>
      d.isActive &&
      !d.deletedAt &&
      ["UPLOADED", "VERIFIED"].includes(d.status) &&
      d.fileUrl,
  );
  for (const [type, label] of [
    ["PASSPORT", "Passport Information Page"],
    ["PASSPORT_FULL_SCAN", "Full Scanned Copy of Passport"],
    ["PHOTO", "Student’s Passport Photo"],
    ["ACADEMIC_DOCUMENTS", "Academic Documents"],
  ]) {
    if (
      !usable.some((d) =>
        type === "ACADEMIC_DOCUMENTS"
          ? ACADEMIC_TYPES.includes(d.type)
          : d.type === type,
      )
    )
      add(`documents.${type}`, `Upload ${label}`, 5);
  }
  const selected = englishAttempts.find(
    (r) => r.id === student.selectedEnglishAttemptId && !r.archivedAt,
  );
  if (student.selectedEnglishAttemptId && !selected)
    add(
      "selectedEnglishAttemptId",
      "Review the selected English qualification",
      4,
    );
  if (
    selected &&
    selected.testType !== "NONE" &&
    (selected.testType === "MOI" || selected.status === "COMPLETED")
  ) {
    if (
      !usable.some(
        (d) =>
          d.type === ENGLISH_TYPES[selected.testType] &&
          (d.englishAttemptId === selected.id ||
            (!d.englishAttemptId &&
              (selected.documentIds || []).includes(d.id))),
      )
    )
      add(
        "documents.ENGLISH",
        `Upload ${selected.testType === "MOI" ? "MOI Document" : selected.testType + " Result"} for the selected qualification`,
        5,
      );
  }
  for (const [kind, draft] of Object.entries(
    student.profile?.formDrafts || {},
  )) {
    if (!["qualifications", "english"].includes(kind) || !draft) continue;
    const entered =
      draft.id ||
      (kind === "qualifications"
        ? draft.level ||
          draft.institution ||
          draft.result ||
          draft.completionYear
        : draft.testType);
    if (entered)
      add(
        kind,
        `Add or cancel the unfinished ${kind === "qualifications" ? "academic" : "English"} record`,
        kind === "qualifications" ? 3 : 4,
      );
  }
  const warnings = [];
  if (
    student.profile?.passportExpiresAt &&
    student.profile.passportExpiresAt < today()
  )
    warnings.push(
      "Passport has expired. Renew it before application submission.",
    );
  if (
    selected?.expiresAt &&
    String(
      selected.expiresAt instanceof Date
        ? selected.expiresAt.toISOString()
        : selected.expiresAt,
    ).slice(0, 10) < today()
  )
    warnings.push(
      "The selected English result has expired. Application rules are checked separately.",
    );
  const total =
    6 +
    (selected &&
    selected.testType !== "NONE" &&
    (selected.testType === "MOI" || selected.status === "COMPLETED")
      ? 1
      : 0);
  return {
    percent: Math.round((100 * Math.max(0, total - issues.length)) / total),
    missing: issues.map((i) => i.label),
    issues,
    warnings,
    isComplete: issues.length === 0,
    completedAt: student.profileCompletedAt || null,
  };
}
module.exports = {
  RELATIONSHIPS,
  LEVELS,
  GRADES,
  TESTS,
  SCORE_SCALES,
  ACADEMIC_TYPES,
  ENGLISH_TYPES,
  EXTRA_TYPES,
  ADDRESS_KEYS,
  LINKS,
  today,
  str,
  fail,
  dateOnly,
  phone,
  email,
  resolveAddresses,
  profileCompletion,
};
