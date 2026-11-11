import { useEffect, useRef, useState } from "react";
import api from "../../api/axios";
import { Spinner } from "../ui/loading";
import { Button } from "../ui/button";
import "../../styles/student-profile.css";
import {
  FileText,
  CheckCircle2,
  AlertCircle,
  Files,
  Image,
  GraduationCap,
  HeartPulse,
  ShieldCheck,
  LockKeyhole,
  Circle,
  Plus,
} from "lucide-react";
import ProfileUploadZone from "./ProfileUploadZone";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "../ui/dialog";
import PrivatePreview, { downloadPrivateFile } from "../common/PrivateFile";
import { Field, SelectField } from "./Fields";
import {
  ACADEMIC_TYPES,
  DOC_LABELS,
  ENGLISH_TYPES,
  EXTRAS,
  LEVELS,
} from "./profile";
const ALL_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx";
export default function ProfileDocuments({
  student,
  documents = [],
  qualifications = [],
  englishAttempts = [],
  onRefresh,
  canUpload = true,
  onBusyChange,
}) {
  const [max, setMax] = useState(10 * 1024 * 1024),
    [busy, setBusy] = useState(false),
    [jobs, setJobs] = useState([]),
    [modal, setModal] = useState(false),
    [file, setFile] = useState(null),
    [other, setOther] = useState({
      type: "HEALTH_DECLARATION",
      uploadKey: crypto.randomUUID(),
    }),
    [error, setError] = useState(""),
    [preview, setPreview] = useState(null),
    [qualificationId, setQualification] = useState("");
  const locked = useRef(false),
    replaceInput = useRef(null),
    replaceRow = useRef(null);
  useEffect(() => {
    api
      .get("/students/profile-options")
      .then((r) => setMax(r.data.data.maxFileSize))
      .catch(() => {});
  }, []);
  const selected = englishAttempts.find(
    (r) => r.id === student.selectedEnglishAttemptId,
  );
  const active = documents.filter((d) => d.isActive && !d.deletedAt);
  const setWorking = (value) => {
    locked.current = value;
    setBusy(value);
    onBusyChange?.(value);
  };
  const updateJob = (key, patch) =>
    setJobs((rows) =>
      rows.map((j) => (j.key === key ? { ...j, ...patch } : j)),
    );
  const upload = async (files, data = {}, replacement) => {
    if (locked.current) return false;
    if (!student.id) {
      setError("Save the student draft before uploading.");
      return false;
    }
    const batch = files.map((f) => ({
      file: f,
      fileName: f.name,
      key: replacement
        ? crypto.randomUUID()
        : data.uploadKey || crypto.randomUUID(),
      data,
      replacement,
      progress: 0,
      state: "uploading",
    }));
    setJobs((rows) => [
      ...rows.filter((j) => !batch.some((b) => b.key === j.key)),
      ...batch,
    ]);
    setError("");
    setWorking(true);
    let success = true;
    for (const job of batch) {
      try {
        if (job.file.size > max)
          throw new Error(`File exceeds ${(max / 1024 / 1024).toFixed(0)} MB`);
        const fd = new FormData();
        fd.append("studentId", student.id);
        fd.append("file", job.file);
        fd.append("uploadKey", job.key);
        for (const [k, v] of Object.entries(job.data))
          if (v && k !== "uploadKey") fd.append(k, v);
        const config = {
          headers: { "Content-Type": "multipart/form-data" },
          onUploadProgress: (e) =>
            updateJob(job.key, {
              progress: e.total ? Math.round((e.loaded / e.total) * 100) : null,
            }),
        };
        if (replacement)
          await api.put(`/documents/${replacement.id}/replace`, fd, config);
        else await api.post("/documents/upload", fd, config);
        updateJob(job.key, { state: "saved", progress: 100, file: null });
      } catch (e) {
        success = false;
        const message =
          e.response?.data?.message || e.message || "Upload failed";
        updateJob(job.key, { state: "error", error: message });
        setError(message);
      }
    }
    try {
      await onRefresh?.();
    } catch {
      setError(
        "Files were uploaded, but the list could not refresh. Reload to check.",
      );
      success = false;
    } finally {
      setWorking(false);
    }
    return success;
  };
  const archive = async (row) => {
    if (locked.current) return;
    setWorking(true);
    setError("");
    try {
      await api.delete(`/documents/${row.id}`);
      await onRefresh?.();
    } catch (e) {
      setError(e.response?.data?.message || "Could not archive document");
    } finally {
      setWorking(false);
    }
  };
  const cards = (rows) =>
    rows.map((d) => (
      <article
        key={d.id}
        className="profile-file-card min-w-0 rounded-lg border bg-background p-3"
      >
        <p className="text-xs text-muted-foreground">
          {DOC_LABELS[d.type] || d.type.replaceAll("_", " ")}
        </p>
        <p className="break-words text-sm font-medium">
          {d.title || d.originalName}
        </p>
        <p className="text-xs text-muted-foreground">
          {new Date(d.createdAt).toLocaleDateString()} ·{" "}
          {d.status === "PENDING"
            ? "Upload pending"
            : d.status === "EXPIRED"
              ? "Expired"
              : "Uploaded"}{" "}
          ·{" "}
          {d.verificationStatus === "VERIFIED"
            ? "Verified"
            : d.status === "REJECTED"
              ? "Rejected"
              : "Awaiting review"}{" "}
          · Version {d.version || 1}
        </p>
        {d.storage&&<p className="mt-1 text-xs text-muted-foreground">{d.storage.syncStatus==='SYNCED'?'Private file synced to Drive':d.storage.syncStatus==='FAILED'?'Saved privately · Drive sync needs attention':'Saved privately · Waiting to sync to Drive'}</p>}
        {d.rejectedReason && (
          <p className="text-sm text-destructive">{d.rejectedReason}</p>
        )}
        {d.notes && <p className="break-words text-xs">{d.notes}</p>}
        {!!d.reviews?.length && (
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer font-medium">
              Review history
            </summary>
            <ol className="mt-2 space-y-2">
              {d.reviews.map((r) => (
                <li key={r.id}>
                  {new Date(r.createdAt).toLocaleString()} · {r.status}
                  {r.reason ? ` · ${r.reason}` : ""}
                </li>
              ))}
            </ol>
          </details>
        )}
        {d.applicationId && (
          <p className="text-xs">
            Application:{" "}
            {student.applications?.find((a) => a.id === d.applicationId)
              ?.referenceNo || d.applicationId}
          </p>
        )}
        {d.qualificationId && (
          <p className="text-xs">
            Academic record:{" "}
            {qualifications.find((q) => q.id === d.qualificationId)
              ?.institution || "Retained record"}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-1">
          <Button size="sm" variant="ghost" onClick={() => setPreview(d)}>
            Preview
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              downloadPrivateFile(d.fileUrl, d.originalName).catch(() =>
                setError("Download unavailable or access denied"),
              )
            }
          >
            Download
          </Button>
          {canUpload && d.isActive && (
            <>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  replaceRow.current = d;
                  replaceInput.current?.click();
                }}
              >
                Replace
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => archive(d)}
              >
                Remove
              </Button>
            </>
          )}
        </div>
      </article>
    ));
  const group = (type, label, required = false, data = {}, filter) => {
    const docs = active.filter(filter || ((d) => d.type === type));
    const accept =
      type === "PHOTO"
        ? ".jpg,.jpeg,.png,.webp"
        : type === "PASSPORT_FULL_SCAN"
          ? ".pdf"
          : ALL_ACCEPT;
    const Icon =
      {
        PASSPORT: FileText,
        PASSPORT_FULL_SCAN: Files,
        PHOTO: Image,
        ACADEMIC_DOCUMENTS: GraduationCap,
        HEALTH_DECLARATION: HeartPulse,
      }[type] || FileText;
    const received = docs.some(
      (d) => ["UPLOADED", "VERIFIED"].includes(d.status) && d.fileUrl,
    );
    return (
      <section
        key={type}
        id={`documents.${type === "MOI_CERTIFICATE" || Object.values(ENGLISH_TYPES).includes(type) ? "ENGLISH" : type}`}
        tabIndex={-1}
        aria-labelledby={`upload-heading-${type}`}
        className="profile-upload-card"
      >
        <div className="profile-upload-heading">
          <Icon size={18} aria-hidden="true" />
          <h3 id={`upload-heading-${type}`}>{label}</h3>
          <span
            className={`profile-upload-badge ${received ? "uploaded" : required ? "required" : ""}`}
          >
            {received ? "Uploaded" : required ? "Required" : "Optional"}
          </span>
        </div>
        {canUpload && (
          <ProfileUploadZone
            label={label}
            accept={accept}
            multiple={type !== "PHOTO"}
            disabled={busy || !student.id}
            max={max}
            onFiles={(files) => upload(files, { type, ...data })}
          />
        )}
        {cards(docs)}
        {!docs.length && (
          <p className="profile-upload-empty">
            <Circle size={7} aria-hidden="true" /> No files uploaded
          </p>
        )}
      </section>
    );
  };
  const handled = new Set([
    "PASSPORT",
    "PASSPORT_FULL_SCAN",
    "PHOTO",
    ...ACADEMIC_TYPES,
    ...Object.keys(EXTRAS),
  ]);
  if (selected && selected.testType !== "NONE")
    handled.add(ENGLISH_TYPES[selected.testType]);
  const requiredCount = [
    "PASSPORT",
    "PASSPORT_FULL_SCAN",
    "PHOTO",
    "ACADEMIC_DOCUMENTS",
  ].filter((type) =>
    active.some(
      (d) =>
        (type === "ACADEMIC_DOCUMENTS"
          ? ACADEMIC_TYPES.includes(d.type)
          : d.type === type) &&
        ["UPLOADED", "VERIFIED"].includes(d.status) &&
        d.fileUrl,
    ),
  ).length;
  return (
    <div className="profile-components space-y-5">
      <div className="profile-document-summary">
        <ShieldCheck size={23} aria-hidden="true" />
        <div>
          <strong>Your document checklist</strong>
          <p>
            Files stay private. Uploaded documents will be reviewed by your
            team.
          </p>
        </div>
        <span className="profile-document-count">
          {requiredCount} / 4 groups
        </span>
      </div>
      {!student.id && (
        <p className="profile-upload-note">
          <LockKeyhole size={16} aria-hidden="true" /> Save Draft to enable
          document uploads.
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {group("PASSPORT", DOC_LABELS.PASSPORT, true)}
        {group("PASSPORT_FULL_SCAN", DOC_LABELS.PASSPORT_FULL_SCAN, true)}
        {group("PHOTO", DOC_LABELS.PHOTO, true)}
        <div className="min-w-0 space-y-2">
          {canUpload && qualifications.length > 0 && (
            <SelectField
              label="Link new academic files to"
              name="documentQualification"
              value={qualificationId}
              options={Object.fromEntries(
                qualifications.map((q) => [
                  q.id,
                  `${LEVELS[q.level] || q.level} · ${q.institution || q.name}`,
                ]),
              )}
              placeholder="Student academic evidence (unlinked)"
              onChange={setQualification}
            />
          )}{" "}
          {group(
            "ACADEMIC_DOCUMENTS",
            DOC_LABELS.ACADEMIC_DOCUMENTS,
            true,
            { qualificationId },
            (d) => ACADEMIC_TYPES.includes(d.type),
          )}
        </div>
      </div>
      {selected &&
        selected.testType !== "NONE" &&
        group(
          ENGLISH_TYPES[selected.testType],
          selected.testType === "MOI"
            ? "MOI Document"
            : `${selected.testType} Result`,
          selected.testType === "MOI" || selected.status === "COMPLETED",
          { englishAttemptId: selected.id },
          (d) =>
            d.type === ENGLISH_TYPES[selected.testType] &&
            (d.englishAttemptId === selected.id ||
              (!d.englishAttemptId &&
                (selected.documentIds || []).includes(d.id))),
        )}
      {selected?.status === "PENDING" && selected.testType !== "NONE" && (
        <p className="text-sm text-muted-foreground">
          Pending Result: a certificate is optional until the result is
          available.
        </p>
      )}
      {group("HEALTH_DECLARATION", "Health Declaration Form")}
      <section className="space-y-3">
        <div className="profile-extras-heading">
          <h3 className="font-semibold">Other Relevant Documents</h3>
          {canUpload && (
            <Button
              variant="outline"
              disabled={busy || !student.id}
              onClick={() => {
                setOther({
                  type: "HEALTH_DECLARATION",
                  uploadKey: crypto.randomUUID(),
                });
                setFile(null);
                setError("");
                setModal(true);
              }}
            >
              <Plus size={14} aria-hidden="true" /> Add Other Relevant Document
            </Button>
          )}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {cards(
            active.filter(
              (d) =>
                Object.hasOwn(EXTRAS, d.type) &&
                d.type !== "HEALTH_DECLARATION",
            ),
          )}
        </div>
      </section>
      {active.some(
        (d) =>
          !handled.has(d.type) ||
          (Object.values(ENGLISH_TYPES).includes(d.type) &&
            d.englishAttemptId !== selected?.id &&
            !(selected?.documentIds || []).includes(d.id)),
      ) && (
        <details className="rounded border p-3">
          <summary className="cursor-pointer text-sm font-medium">
            Other retained files and historical English evidence
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {cards(
              active.filter(
                (d) =>
                  !handled.has(d.type) ||
                  (Object.values(ENGLISH_TYPES).includes(d.type) &&
                    d.englishAttemptId !== selected?.id &&
                    !(selected?.documentIds || []).includes(d.id)),
              ),
            )}
          </div>
        </details>
      )}
      {documents.some((d) => !d.isActive) && (
        <details className="rounded border p-3">
          <summary className="cursor-pointer text-sm font-medium">
            Previous document versions
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {cards(documents.filter((d) => !d.isActive))}
          </div>
        </details>
      )}
      <div aria-live="polite" className="space-y-2">
        {jobs.map((j) => (
          <div
            key={j.key}
            className="profile-upload-job ui-reveal"
            data-state={j.state}
          >
            <div className="profile-upload-job-icon">
              {j.state === "saved" ? (
                <CheckCircle2
                  size={18}
                  className="ui-success-icon"
                  aria-hidden="true"
                />
              ) : j.state === "error" ? (
                <AlertCircle size={18} aria-hidden="true" />
              ) : (
                <Spinner />
              )}
            </div>
            <div className="profile-upload-job-body">
              <p>{j.fileName || j.file?.name || "Document"}</p>
              <p>
                {j.state === "saved"
                  ? "Upload successful · awaiting review"
                  : j.state === "error"
                    ? j.error
                    : j.progress >= 100
                      ? "Processing your document…"
                      : j.progress === null ? "Uploading…" : `Uploading ${j.progress}%`}
              </p>
              {j.state === "uploading" && (
                <div
                  className={`ui-upload-progress ${j.progress >= 100 ? "is-processing" : ""}`}
                  role="progressbar"
                  aria-label={
                    j.progress >= 100
                      ? "Processing document"
                      : "Upload progress"
                  }
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={j.progress === null || j.progress >= 100 ? undefined : j.progress}
                >
                  <span style={{ width: `${j.progress}%` }} />
                </div>
              )}
              {j.state === "error" && (
                <Button
                  size="sm"
                  disabled={busy}
                  variant="outline"
                  className="mt-2"
                  onClick={() =>
                    upload(
                      [j.file],
                      { ...j.data, uploadKey: j.key },
                      j.replacement,
                    )
                  }
                >
                  Retry Upload
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
      {error && (
        <p
          role="alert"
          className="rounded border border-destructive p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      <input
        ref={replaceInput}
        type="file"
        accept={ALL_ACCEPT}
        className="hidden"
        aria-label="Replacement file"
        onChange={(e) => {
          if (e.target.files?.[0])
            upload([e.target.files[0]], {}, replaceRow.current);
          e.target.value = "";
        }}
      />
      <Dialog
        open={modal}
        onOpenChange={(v) => {
          if (!busy) setModal(v);
        }}
      >
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-y-auto">
          <DialogTitle>Add Other Relevant Document</DialogTitle>
          <DialogDescription>
            Add a private file to this student’s profile or one of their
            applications.
          </DialogDescription>
          <SelectField
            label="Document Type"
            name="otherDocumentType"
            value={other.type}
            options={EXTRAS}
            onChange={(v) => setOther({ ...other, type: v })}
          />
          <label className="space-y-1 text-sm font-medium">
            File upload
            <input
              type="file"
              accept={ALL_ACCEPT}
              className="block w-full text-sm"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            <span className="block text-xs font-normal text-muted-foreground">
              PDF, JPEG, PNG, WEBP, DOC, DOCX · Up to{" "}
              {Math.round(max / 1024 / 1024)} MB
            </span>
          </label>
          <Field
            label="Document title (optional)"
            value={other.title}
            onChange={(v) => setOther({ ...other, title: v })}
          />
          <Field
            label="Notes (optional)"
            value={other.notes}
            onChange={(v) => setOther({ ...other, notes: v })}
          />
          {student.applications?.length > 0 && (
            <SelectField
              label="Application (optional)"
              value={other.applicationId}
              options={Object.fromEntries(
                student.applications.map((a) => [
                  a.id,
                  `${a.referenceNo} · ${a.university?.name || a.program || ""}`,
                ]),
              )}
              placeholder="Student profile"
              onChange={(v) => setOther({ ...other, applicationId: v })}
            />
          )}{" "}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <Button
              disabled={busy || !file || !other.type}
              loading={busy}
              onClick={async () => {
                if (await upload([file], other)) setModal(false);
              }}
            >
              {busy ? "Saving…" : "Save Document"}
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => setModal(false)}
            >
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!preview}
        onOpenChange={(v) => {
          if (!v) setPreview(null);
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-4xl">
          <DialogTitle>
            {preview?.title || preview?.originalName || "Document preview"}
          </DialogTitle>
          <DialogDescription>
            Private document preview. Download to open formats your browser
            cannot display.
          </DialogDescription>
          {preview && (
            <PrivatePreview
              src={preview.fileUrl}
              title={preview.originalName}
              className="h-[65dvh] w-full rounded border"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
