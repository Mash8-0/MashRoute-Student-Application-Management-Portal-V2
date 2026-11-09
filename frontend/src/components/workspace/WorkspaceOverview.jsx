import { LoadingState } from "../ui/loading";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../api/axios";
import TasksPanel from "./TasksPanel";
export default function WorkspaceOverview({ studentId, section = "overview" }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api
      .get(`/workspace/students/${studentId}`)
      .then((r) => setData(r.data.data))
      .catch((e) =>
        setError(e.response?.data?.message || "Workspace could not load"),
      );
  }, [studentId]);
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <LoadingState label="Loading workspace…" variant="cards" rows={3} />;
  if (section === "activity")
    return (
      <div className="space-y-3">
        {data.activity.length ? (
          data.activity.map((a) => (
            <p key={a.id}>
              {a.action.replaceAll("_", " ")} ·{" "}
              {new Date(a.createdAt).toLocaleString()}
            </p>
          ))
        ) : (
          <p>No recorded profile activity.</p>
        )}
      </div>
    );
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">Profile completion</p>
          <strong className="text-2xl">{data.completion.percent}%</strong>
          <progress
            className="w-full"
            max="100"
            value={data.completion.percent}
          />
          <Link
            className="text-sm text-primary"
            to={`/students/${studentId}/edit`}
          >
            {data.completion.missing.length} requirements to complete
          </Link>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">Active applications</p>
          <strong className="text-2xl">{data.activeApplicationCount}</strong>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">Next action</p>
          <strong>{data.tasks[0]?.title || "Set the next action below"}</strong>
          <p className="text-sm">
            {data.tasks[0]?.dueAt
              ? new Date(data.tasks[0].dueAt).toLocaleDateString()
              : "No due date set"}
          </p>
        </div>
      </div>
      {data.applications.map((a) => (
        <Link
          key={a.id}
          className="block rounded-lg border p-4 hover:border-primary"
          to={`/applications/${a.id}`}
        >
          <strong>{a.university?.name || "University selection needed"}</strong>
          <p className="text-sm">
            {a.program || "Programme selection needed"} ·{" "}
            {a.admissionStage.replaceAll("_", " ")}
          </p>
        </Link>
      ))}
      <TasksPanel studentId={studentId} />
    </div>
  );
}
