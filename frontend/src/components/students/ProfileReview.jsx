import { Button } from "../ui/button";
import "../../styles/student-profile.css";
import { ClipboardCheck, CheckCircle2, Pencil } from "lucide-react";
import {
  addressText,
  resolvedAddresses,
  RELATIONSHIPS,
  LEVELS,
  GRADES,
  TESTS,
  DOC_LABELS,
  day,
  expired,
  completionIssues,
} from "./profile";
const shown = (v) =>
  v === null || v === undefined || v === "" ? "Not Provided" : String(v);
function Values({ rows }) {
  return (
    <dl className="grid gap-3 text-sm sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="whitespace-pre-wrap break-words font-medium">
            {shown(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
export default function ProfileReview({
  student,
  qualifications = [],
  englishAttempts = [],
  documents = [],
  onEdit,
  extraIssues = [],
}) {
  const a = resolvedAddresses(student.addresses, student.addressLinks);
  const g = student.guardianContact || {};
  const p = student.profile || {};
  const issues = [
    ...completionIssues(student, documents, englishAttempts),
    ...extraIssues,
  ];
  const section = (title, step, children) => (
    <section className="profile-review-section space-y-3 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{title}</h3>
        {onEdit && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onEdit(step)}
            aria-label={`Edit ${title}`}
          >
            <Pencil size={12} aria-hidden="true" /> Edit
          </Button>
        )}
      </div>
      {children}
    </section>
  );
  const addressLabel = (key) =>
    `${addressText(a[key])}${student.addressLinks?.[key] ? " (Inherited · linked to current address)" : ""}`;
  return (
    <div className="profile-components profile-review space-y-4">
      <div
        className={`profile-review-banner ${issues.length ? "" : "is-complete"}`}
      >
        <div className="profile-review-title">
          {issues.length ? (
            <ClipboardCheck size={21} aria-hidden="true" />
          ) : (
            <CheckCircle2 size={21} aria-hidden="true" />
          )}
          <h2 className="font-semibold">Final Profile Review</h2>
        </div>
        <p className="mt-1 text-sm">
          {issues.length
            ? `${issues.length} requirement${issues.length === 1 ? "" : "s"} to review before completion`
            : "All profile completion requirements are met"}
          . Application readiness is assessed separately.
        </p>
        {student.profileCompletedAt && (
          <p className="mt-2 text-xs text-muted-foreground">
            Last completed{" "}
            {new Date(student.profileCompletedAt).toLocaleString()}. Current
            requirements are shown above.
          </p>
        )}
        {issues.length > 0 && (
          <ul className="mt-3 space-y-2">
            {issues.map((issue, i) => (
              <li key={`${issue.field}-${i}`}>
                {onEdit ? (
                  <button
                    type="button"
                    className="text-left text-sm text-primary underline underline-offset-2"
                    onClick={() => onEdit(issue.step, issue.field)}
                  >
                    {issue.label}
                  </button>
                ) : (
                  <span className="text-sm">{issue.label}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      {section(
        "Source and Ownership",
        0,
        <Values
          rows={[
            ["Full Name", student.fullName],
            [
              "Relation with the Company",
              RELATIONSHIPS[student.companyRelationship],
            ],
            ["Email", student.email],
            ["Phone Number", student.phone],
            ["Source", student.sourceType?.replaceAll("_", " ")],
            ["Source Agent", student.sourceAgent?.displayName],
            [
              "Assigned Staff",
              student.assignedStaff
                ? `${student.assignedStaff.firstName} ${student.assignedStaff.lastName}`
                : "Unassigned",
            ],
          ]}
        />,
      )}
      {student.legacyProfile?.unmappedRelationship && (
        <p className="rounded border p-3 text-sm">
          Original relationship needs review:{" "}
          {student.legacyProfile.unmappedRelationship}
        </p>
      )}
      {section(
        "Identity & Information",
        1,
        <>
          <Values
            rows={[
              ["Given Name", student.givenName],
              ["Surname", student.surname],
              ["Passport Number", student.passportNumber],
              ["Nationality", student.nationality],
              ["Date of Birth", day(student.dateOfBirth)],
              ["Passport Issuing Country", p.passportCountry],
              ["Passport Issuing Date", p.passportIssuedAt],
              ["Passport Expiry Date", p.passportExpiresAt],
            ]}
          />
          {expired(p.passportExpiresAt) && (
            <p className="text-sm text-amber-700">
              Passport expired. Record its renewal before application
              submission.
            </p>
          )}
        </>,
      )}
      {section(
        "Student Contact",
        2,
        <Values
          rows={[
            ["Student’s Email", student.email],
            ["Student’s Phone Number", student.phone],
            ["Student’s WhatsApp Number", student.whatsapp],
            ["Current Address", addressLabel("studentCurrent")],
            ["Permanent Address", addressLabel("studentPermanent")],
            ["Emergency Contact", student.emergencyContact],
            ["Emergency Phone", student.emergencyPhone],
          ]}
        />,
      )}
      {section(
        "Guardian/Sponsor Contact",
        2,
        <Values
          rows={[
            ["Guardian Name", p.guardianName],
            ["Sponsor Name", student.sponsorName],
            ["Existing Sponsor Contact", student.sponsorContact],
            ["Guardian’s / Sponsor’s Email", g.email],
            ["Guardian’s / Sponsor’s Phone Number", g.phone],
            ["Guardian’s / Sponsor’s WhatsApp Number", g.whatsapp],
            ["Current Address", addressLabel("guardianCurrent")],
            ["Permanent Address", addressLabel("guardianPermanent")],
          ]}
        />,
      )}
      {section(
        "Academic Records",
        3,
        qualifications.length ? (
          <div className="space-y-3">
            {qualifications.map((q) => (
              <div key={q.id} className="rounded border bg-muted/10 p-3">
                <p className="text-sm font-semibold">
                  {LEVELS[q.level] || q.level}
                </p>
                <Values
                  rows={[
                    ["Institution Name", q.institution],
                    ["Institution’s Country", q.country],
                    ["Grade / GPA / CGPA", q.result],
                    [
                      "Grade Out Of",
                      GRADES[q.gradingScale] ||
                        q.gradingScale ||
                        "Not Applicable / unselected",
                    ],
                    ["Completion Year", q.completionYear],
                  ]}
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Not Provided</p>
        ),
      )}
      {section(
        "English Qualification",
        4,
        englishAttempts.length ? (
          <div className="space-y-3">
            {englishAttempts.map((e) => (
              <div key={e.id} className="rounded border bg-muted/10 p-3">
                <p className="text-sm font-semibold">
                  {TESTS[e.testType] || e.testType}
                  {student.selectedEnglishAttemptId === e.id
                    ? " · Selected for profile"
                    : ""}
                </p>
                {["NONE", "MOI"].includes(e.testType) ? (
                  <p className="text-sm">Test details: Not Applicable</p>
                ) : (
                  <>
                    <Values
                      rows={[
                        [
                          "Test Mode",
                          { ONLINE: "Online", PHYSICAL: "Physical" }[
                            e.testMode
                          ],
                        ],
                        ["Result’s Publish Date", day(e.publishedAt)],
                        ["Result’s Expiry Date", day(e.expiresAt)],
                        ["Overall Score", e.overallScore],
                        [
                          "Result Status",
                          e.status === "PENDING"
                            ? "Pending Result"
                            : "Result Available",
                        ],
                        ["Test Reference", e.reference],
                      ]}
                    />
                    {expired(e.expiresAt) && (
                      <p className="text-sm text-amber-700">
                        Expired result · retained for history
                      </p>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            None selected. No English document requirement.
          </p>
        ),
      )}
      {section(
        "Uploaded Documents",
        5,
        documents.some((d) => d.isActive) ? (
          <ul className="space-y-2 text-sm">
            {documents
              .filter((d) => d.isActive)
              .map((d) => (
                <li key={d.id} className="break-words">
                  {DOC_LABELS[d.type] || d.type.replaceAll("_", " ")}:{" "}
                  {d.title || d.originalName} ·{" "}
                  {d.status === "VERIFIED"
                    ? "Verified"
                    : d.status === "UPLOADED"
                      ? "Uploaded, awaiting review"
                      : d.status}
                </li>
              ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Not Provided</p>
        ),
      )}
    </div>
  );
}
