import { useState } from "react";
import { documentAPI } from "../../api/endpoints";
import { Button } from "../ui/button";
export default function ApplicationEvidenceUpload({
  applicationId,
  studentId,
  onSaved,
}) {
  const [file, setFile] = useState(null),
    [type, setType] = useState("ADDITIONAL"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const upload = async () => {
    setBusy(true);
    try {
      const body = new FormData();
      body.append("studentId", studentId);
      body.append("applicationId", applicationId);
      body.append("type", type);
      body.append("file", file);
      await documentAPI.upload(body);
      setError("");
      setFile(null);
      await onSaved?.();
    } catch (e) {
      setError(e.response?.data?.message || "Upload failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-3 rounded border p-3 sm:grid-cols-2">
      <label className="text-sm">
        Evidence type
        <select
          className="w-full rounded border bg-background p-2"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option value="ADDITIONAL">
            University confirmation or supporting evidence
          </option>
          <option value="OFFER_LETTER">University offer letter</option>
        </select>
      </label>
      <label className="text-sm">
        File
        <input
          className="block w-full text-sm"
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
      </label>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <Button disabled={!file || busy} onClick={upload}>
        {busy ? "Uploading…" : "Upload application evidence"}
      </Button>
    </div>
  );
}
