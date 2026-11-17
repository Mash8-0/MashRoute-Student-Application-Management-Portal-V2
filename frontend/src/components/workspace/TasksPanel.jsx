import { LoadingState } from "../ui/loading";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import api from "../../api/axios";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { useConfirm } from '../ui/confirm';
export default function TasksPanel({ studentId, applicationId }) {
  const ask = useConfirm();
  const admin = ["TENANT_ADMIN", "SUPER_ADMIN"].includes(
    useAuthStore((s) => s.user?.role),
  );
  const [staff, setStaff] = useState([]);
  useEffect(() => {
    if (admin)
      api
        .get("/workspace/staff")
        .then((r) => setStaff(r.data.data))
        .catch(() => {});
  }, [admin]);
  const [params, setParams] = useSearchParams();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    title: "",
    dueAt: "",
    priority: "MEDIUM",
  });
  const view = params.get("view") || "mine";
  const page = Number(params.get("page") || 1);
  const load = () => {
    setLoading(true);
    api
      .get("/workspace/tasks", {
        params: { studentId, applicationId, view, page, limit: 20 },
      })
      .then((r) => {
        setRows(r.data.data.rows);
        setTotal(r.data.data.pagination.total);
      })
      .catch((e) =>
        setError(e.response?.data?.message || "Could not load work"),
      )
      .finally(() => setLoading(false));
  };
  useEffect(load, [studentId, applicationId, view, page]);
  const create = async () => {
    try {
      await api.post("/workspace/tasks", {
        ...form,
        ownerId: form.ownerId || undefined,
        studentId,
        applicationId,
      });
      setForm({ ...form, title: "" });
      load();
    } catch (e) {
      setError(e.response?.data?.message || "Task could not be saved");
    }
  };
  const complete = async (row) => {
    const evidence = await ask({ title: 'Complete this task', inputLabel: 'Describe the completed action or provide an evidence reference', required: true, confirmLabel: 'Mark complete' });
    if (!evidence) return;
    try {
      await api.patch(`/workspace/tasks/${row.id}`, {
        revision: row.revision,
        status: "COMPLETED",
        evidence,
      });
      load();
    } catch (e) {
      setError(e.response?.data?.message || "Task could not be completed");
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {[
          ["mine", "My work"],
          ["deadlines", "Overdue & due soon"],
          ["soon", "Due soon"],
          ["overdue", "Overdue"],
          ["unassigned", "Unassigned"],
          ["team", "Authorized team"],
        ].map(([v, label]) => (
          <Button
            key={v}
            variant={view === v ? "default" : "outline"}
            onClick={() =>
              setParams((p) => {
                p.set("view", v);
                p.delete("page");
                return p;
              })
            }
          >
            {label}
          </Button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {loading && <LoadingState label="Loading your tasks…" />}
      {!loading && !rows.length && (
        <p className="rounded-lg border p-5 text-muted-foreground">
          No tasks in this queue.
        </p>
      )}
      {!loading && rows.map((row) => (
        <div
          key={row.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4"
        >
          <div>
            <strong>{row.title}</strong>
            <p className="text-sm text-muted-foreground">
              {row.taskType.replaceAll("_", " ")} · {row.priority} ·{" "}
              {row.dueAt
                ? new Date(row.dueAt).toLocaleDateString()
                : "Due date needed"}{" "}
              ·{" "}
              {row.owner
                ? `${row.owner.firstName} ${row.owner.lastName}`
                : row.ownerId
                  ? "Case owner"
                  : "Unassigned"}
            </p>
            {row.description && <p className="text-sm">{row.description}</p>}
            {row.applicationId && (
              <Link
                className="link-target text-sm text-primary underline"
                to={`/applications/${row.applicationId}`}
              >
                Open application
              </Link>
            )}
          </div>
          {row.taskType.startsWith("DOCUMENT:") ? (
            <Link
              className="text-sm text-primary underline"
              to={`/students/${row.studentId}?tab=documents`}
            >
              Upload correction
            </Link>
          ) : (
            <Button variant="outline" onClick={() => complete(row)}>
              Complete
            </Button>
          )}
        </div>
      ))}
      <div className="flex items-center justify-between">
        <Button
          variant="outline"
          disabled={page === 1}
          onClick={() =>
            setParams((p) => {
              p.set("page", page - 1);
              return p;
            })
          }
        >
          Previous
        </Button>
        <span className="text-sm">{total} tasks</span>
        <Button
          variant="outline"
          disabled={page * 20 >= total}
          onClick={() =>
            setParams((p) => {
              p.set("page", page + 1);
              return p;
            })
          }
        >
          Next
        </Button>
      </div>
      {(studentId || applicationId) && (
        <div className="grid gap-3 rounded-lg border p-4 sm:grid-cols-3">
          <label className="text-sm">
            Next action
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </label>
          <label className="text-sm">
            Due date
            <Input
              type="date"
              value={form.dueAt}
              onChange={(e) => setForm({ ...form, dueAt: e.target.value })}
            />
          </label>
          <label className="text-sm">
            Priority
            <select
              className="w-full rounded border bg-background p-2"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              {["LOW", "MEDIUM", "HIGH", "URGENT"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label className="text-sm sm:col-span-2">
            Details
            <Input
              value={form.description || ""}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
            />
          </label>
          {admin && (
            <label className="text-sm">
              Owner
              <select
                className="w-full rounded border bg-background p-2"
                value={form.ownerId || ""}
                onChange={(e) => setForm({ ...form, ownerId: e.target.value })}
              >
                <option value="">Me</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.firstName} {s.lastName}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="text-sm">
            Task type
            <select
              className="w-full rounded border bg-background p-2"
              value={form.taskType || "FOLLOW_UP"}
              onChange={(e) => setForm({ ...form, taskType: e.target.value })}
            >
              {[
                "FOLLOW_UP",
                "DOCUMENT:PASSPORT",
                "DOCUMENT:ACADEMIC_DOCUMENTS",
                "DOCUMENT:IELTS_CERTIFICATE",
                "PAYMENT_REVIEW",
                "EMGS_FOLLOW_UP",
                "ACCOMMODATION",
                "PICKUP",
                "REGISTRATION",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <Button className="self-end" onClick={create}>
            Add task
          </Button>
        </div>
      )}
    </div>
  );
}
