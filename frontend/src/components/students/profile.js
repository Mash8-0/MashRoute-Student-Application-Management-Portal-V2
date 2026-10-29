export const STEPS = [
  "Source and Ownership",
  "Identity & Information",
  "Contact & Guardian Information",
  "Academic Records",
  "English Proficiency Qualification",
  "Documents & Review",
];
export const RELATIONSHIPS = {
  STAFF: "Staff",
  AGENT: "Agent",
  REFERRAL_PARTNER: "Referral Partner",
  PARTNER: "Partner",
};
export const LEVELS = {
  O_LEVEL: "O-LEVEL",
  A_LEVEL: "A-Level",
  SSC: "Secondary School Certificate",
  HSC: "Higher Secondary Certificate",
  DIPLOMA: "Diploma",
  BACHELOR: "Bachelor’s Degree",
  MASTERS: "Master’s Degree",
  PHD: "PhD / Doctorate Degree",
};
export const GRADES = { CGPA_4: "CGPA 4.00", GPA_5: "GPA 5.00" };
export const TESTS = {
  IELTS: "IELTS",
  PTE: "PTE",
  TOEFL: "TOEFL",
  DUOLINGO: "Duolingo",
  MOI: "MOI",
  NONE: "None / Not Available",
  OTHER: "Other",
};
export const ENGLISH_TYPES = {
  IELTS: "IELTS_CERTIFICATE",
  PTE: "PTE_CERTIFICATE",
  MOI: "MOI_CERTIFICATE",
  TOEFL: "ENGLISH_PROFICIENCY",
  DUOLINGO: "ENGLISH_PROFICIENCY",
  OTHER: "ENGLISH_PROFICIENCY",
};
export const ACADEMIC_TYPES = [
  "ACADEMIC_DOCUMENTS",
  "SSC_CERTIFICATE",
  "HSC_CERTIFICATE",
  "DIPLOMA",
  "BACHELOR_DEGREE",
  "MASTERS_DEGREE",
  "TRANSCRIPT",
];
export const EXTRAS = {
  HEALTH_DECLARATION: "Health Declaration Form",
  STATEMENT_OF_PURPOSE: "Statement of Purpose (SOP)",
  UNIVERSITY_APPLICATION_FORM: "University Application Form",
  SIGNED_OFFER_LETTER: "Signed University Offer Letter",
  UNIVERSITY_RELEVANT_FORM: "University Relevant Form",
};
export const DOC_LABELS = {
  PASSPORT: "Passport Information Page",
  PASSPORT_FULL_SCAN: "Full Scanned Copy of Passport",
  PHOTO: "Student’s Passport Photo",
  ACADEMIC_DOCUMENTS: "Academic Documents",
  ...EXTRAS,
};
export const LINK_SOURCES = {
  studentPermanent: "studentCurrent",
  guardianCurrent: "studentCurrent",
  guardianPermanent: "guardianCurrent",
};
export const LINK_LABELS = {
  studentPermanent: "Same as student’s current address",
  guardianCurrent: "Same as student’s current address",
  guardianPermanent: "Same as guardian/sponsor’s current address",
};
export function resolvedAddresses(addresses = {}, links = {}) {
  const result = { ...addresses };
  for (const [target, source] of Object.entries(LINK_SOURCES))
    if (links[target]) result[target] = { ...(result[source] || {}) };
  return result;
}
export const addressText = (a) =>
  a
    ? [a.line1, a.cityName, a.regionName, a.postcode, a.countryName]
        .filter(Boolean)
        .join(", ") ||
      a.legacyText ||
      "Not Provided"
    : "Not Provided";
export const day = (v) => (v ? String(v).slice(0, 10) : "");
export const expired = (v) =>
  !!v && day(v) < new Date().toISOString().slice(0, 10);
export function completionIssues(student, documents, english) {
  const issues = [];
  const add = (field, label, step) => issues.push({ field, label, step });
  if (!student.fullName?.trim()) add("fullName", "Enter Full Name", 0);
  if (!student.sourceType) add("sourceType", "Select Source", 0);
  const valid = documents.filter(
    (d) =>
      d.isActive &&
      !d.deletedAt &&
      ["UPLOADED", "VERIFIED"].includes(d.status) &&
      d.fileUrl,
  );
  for (const type of [
    "PASSPORT",
    "PASSPORT_FULL_SCAN",
    "PHOTO",
    "ACADEMIC_DOCUMENTS",
  ])
    if (
      !valid.some((d) =>
        type === "ACADEMIC_DOCUMENTS"
          ? ACADEMIC_TYPES.includes(d.type)
          : d.type === type,
      )
    )
      add(`documents.${type}`, `Upload ${DOC_LABELS[type]}`, 5);
  const selected = english.find(
    (r) => r.id === student.selectedEnglishAttemptId,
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
    (selected.testType === "MOI" || selected.status === "COMPLETED") &&
    !valid.some(
      (d) =>
        d.type === ENGLISH_TYPES[selected.testType] &&
        (d.englishAttemptId === selected.id ||
          (!d.englishAttemptId && (selected.documentIds || []).includes(d.id))),
    )
  )
    add(
      "documents.ENGLISH",
      `Upload ${selected.testType === "MOI" ? "MOI Document" : selected.testType + " Result"} for the selected qualification`,
      5,
    );
  return issues;
}
