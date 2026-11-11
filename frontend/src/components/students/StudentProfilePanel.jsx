import { LoadingState } from "../ui/loading";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../api/axios";
import ProfileReview from "./ProfileReview";
import ProfileDocuments from "./ProfileDocuments";
import "../../styles/student-profile.css";
export default function StudentProfilePanel({
  student,
  mode = "review",
  canEdit = true,
  onRefresh,
}) {
  const navigate = useNavigate();
  const [data, setData] = useState(null),
    [error, setError] = useState("");
  const load = async () => {
    const r = await api.get(`/students/${student.id}/profile-review`);
    setData(r.data.data);
  };
  useEffect(() => {
    load().catch(() => setError("Could not load student profile review"));
  }, [student.id, student.revision, mode]);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <LoadingState label="Loading profile…" variant="form" />;
  const combined = {
    ...student,
    ...data.student,
    applications: student.applications,
  };
  return mode === "documents" ? (
    <ProfileDocuments
      student={combined}
      documents={data.documents}
      qualifications={data.qualifications}
      englishAttempts={data.englishAttempts}
      canUpload={canEdit}
      onRefresh={async () => {
        await load();
        await onRefresh?.();
      }}
    />
  ) : (
    <ProfileReview
      student={combined}
      documents={data.documents}
      qualifications={data.qualifications}
      englishAttempts={data.englishAttempts}
      onEdit={
        canEdit
          ? (step) => navigate(`/students/${student.id}/edit?step=${step}`)
          : undefined
      }
    />
  );
}
