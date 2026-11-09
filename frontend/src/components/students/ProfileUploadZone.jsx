import { useState } from "react";
import { UploadCloud } from "lucide-react";

export default function ProfileUploadZone({
  label,
  accept,
  multiple,
  disabled,
  max,
  onFiles,
}) {
  const [dragging, setDragging] = useState(false);
  const receive = (files) => {
    setDragging(false);
    if (disabled) return;
    const selected = Array.from(files || []);
    if (selected.length) onFiles(multiple ? selected : selected.slice(0, 1));
  };
  return (
    <label
      className={`profile-dropzone ${dragging ? "is-dragging" : ""} ${disabled ? "is-disabled" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        receive(event.dataTransfer.files);
      }}
    >
      <UploadCloud className="profile-upload-cloud" aria-hidden="true" />
      <strong>{dragging ? "Drop files to upload" : "Click to upload"}</strong>
      <span className="drop-description">
        or drag and drop {multiple ? "your files" : "a photo"}
      </span>
      <span className="drop-formats">
        {accept === ".pdf"
          ? "PDF · Multiple files supported"
          : accept === ".jpg,.jpeg,.png,.webp"
            ? "JPG, PNG or WEBP"
            : "PDF, JPG, PNG, WEBP, DOC or DOCX"}
        <br />
        Up to {Math.round(max / 1024 / 1024)} MB per file
      </span>
      <input
        type="file"
        aria-label={`Upload ${label}`}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          receive(event.target.files);
          event.target.value = "";
        }}
      />
    </label>
  );
}
