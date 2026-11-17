import { LoadingState } from "../ui/loading";
import { useEffect, useState, useRef } from "react";
import { Link } from "react-router-dom";
import api from "../../api/axios";
import { useAuthStore } from "../../store/authStore";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { useConfirm } from '../ui/confirm';
import KPICard from "../common/KPICard";
import { CreditCard, CheckCircle2, Clock, AlertCircle } from "lucide-react";
export default function InvoicesPanel() {
  const ask = useConfirm();
  const user=useAuthStore(s=>s.user),operationStorage=`invoice-operation:${user?.tenantId}:${user?.id}`;
  const lock=useRef(false);
  const [busy,setBusy]=useState(false),[pending,setPending]=useState(()=>{try{return JSON.parse(sessionStorage.getItem(operationStorage));}catch{return null;}});
  const [rows, setRows] = useState([]),
    [loading, setLoading] = useState(true),
    [apps, setApps] = useState([]),
    [accounts, setAccounts] = useState([]),
    [search, setSearch] = useState(""),
    [edit, setEdit] = useState(null),
    [error, setError] = useState(""),
    [message,setMessage] = useState(""),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [form, setForm] = useState({
      applicationId: "",
      currency: "MYR",
      description: "",
      amount: "",
      dueDate: "",
      destinationAccountId: "",
    });
  const load = () => {
    setLoading(true);
    return     api
      .get("/invoices", { params: { page, limit: 20 } })
      .then((r) => {
        setRows(r.data.data);
        setTotal(r.data.pagination?.total || 0);
      })
      .catch((e) =>
        setError(e.response?.data?.message || "Invoices could not load"),
      ).finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
  }, [page]);
  useEffect(() => {
    const timer = setTimeout(
      () =>
        api
          .get("/applications", { params: { search, limit: 30 } })
          .then((r) => setApps(r.data.data))
          .catch(() => {}),
      250,
    );
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    api
      .get("/emgs-payments/accounts", { params: { currency: form.currency } })
      .then((r) => setAccounts(r.data.data || []))
      .catch(() => {});
  }, [form.currency]);
  const run = async (fn) => {
    if(lock.current||pending)return;lock.current=true;setBusy(true);
    try {
      await fn();
      setError("");
      await load();
    } catch (e) {
      setError(e.response?.data?.message || "Invoice result is unconfirmed. Refresh the list before retrying.");
    }finally{lock.current=false;setBusy(false);}
  };
  const saveDraft=async(existing)=>{
    if(lock.current)return;lock.current=true;setBusy(true);setError('');
    const job=existing||{key:crypto.randomUUID(),body:{...form}};
    sessionStorage.setItem(operationStorage,JSON.stringify(job));setPending(job);
    try{
      let committed=false;
      if(existing){try{await api.get(`/finance/ledger/operations/${job.key}`);committed=true;}catch(e){if(e.response?.status!==404)throw e;}}
      if(!committed)await api.post('/invoices',job.body,{headers:{'Idempotency-Key':job.key},timeout:25000});
      sessionStorage.removeItem(operationStorage);setPending(null);await load();
    }catch(e){if(e.response&&e.response.status<500){sessionStorage.removeItem(operationStorage);setPending(null);}setError(e.response?.data?.message||'Save result is unconfirmed. Check the same operation before retrying.');}
    finally{lock.current=false;setBusy(false);}
  };
  const download = async (row) => {
    const r = await api.get(`/invoices/${row.id}/download`, {
      responseType: "blob",
    });
    const u = URL.createObjectURL(r.data);
    const a = document.createElement("a");
    a.href = u;
    a.download = `${row.invoiceNo}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  const stats = {
    total: total || rows.length,
    paid: rows.filter((r) => r.status === "PAID").length,
    pending: rows.filter((r) => r.status === "PENDING" || r.status === "DRAFT" || r.status === "ISSUED").length,
    overdue: rows.filter((r) => r.status === "OVERDUE").length,
  };

  return (
    <div className="space-y-5">
      {/* 4 Glowing Invoices KPI Cards (Navy, Green, Orange, Red) matching Image 2 */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4" data-testid="invoices-kpi-cards">
        <KPICard
          title="Total Invoices"
          value={stats.total}
          icon={CreditCard}
          color="navy"
          loading={loading && !rows.length}
        />
        <KPICard
          title="Paid"
          value={stats.paid}
          icon={CheckCircle2}
          color="green"
          loading={loading && !rows.length}
        />
        <KPICard
          title="Pending"
          value={stats.pending}
          icon={Clock}
          color="orange"
          loading={loading && !rows.length}
        />
        <KPICard
          title="Overdue"
          value={stats.overdue}
          icon={AlertCircle}
          color="red"
          loading={loading && !rows.length}
        />
      </div>

      {loading && <LoadingState label="Loading invoices…" variant={rows.length ? "inline" : "list"} />}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {message&&<p role="status" className="text-sm">{message}</p>}
      {pending&&<div className="rounded border p-3 text-sm"><p>Invoice save needs confirmation. Operation {pending.key}</p><Button disabled={busy} onClick={()=>saveDraft(pending)}>Check invoice / safely resume</Button></div>}
      <fieldset disabled={busy||!!pending} className="min-w-0 space-y-4">
      <details>
        <summary className="cursor-pointer font-semibold">
          Create an invoice
        </summary>
        <div className="mt-3 grid gap-3 rounded border p-4 sm:grid-cols-2">
          <label className="text-sm">
            Find student or application
            <Input value={search} onChange={(e) => setSearch(e.target.value)} />
            <select
              className="mt-1 w-full rounded border bg-background p-2"
              value={form.applicationId}
              onChange={(e) =>
                setForm({ ...form, applicationId: e.target.value })
              }
            >
              <option value="">Choose application</option>
              {apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.student?.fullName} · {a.referenceNo}
                </option>
              ))}
            </select>
          </label>
          {["description", "amount", "currency", "dueDate"].map((k) => (
            <label className="text-sm" key={k}>
              {k.replace(/([A-Z])/g, " $1")}
              <Input
                type={k === "dueDate" ? "date" : "text"}
                value={form[k]}
                onChange={(e) => setForm({ ...form, [k]: e.target.value })}
              />
            </label>
          ))}
          <label className="text-sm">
            Payment destination
            <select
              className="w-full rounded border bg-background p-2"
              value={form.destinationAccountId}
              onChange={(e) =>
                setForm({ ...form, destinationAccountId: e.target.value })
              }
            >
              <option value="">Choose payment account</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label} · {a.currency}
                </option>
              ))}
            </select>
          </label>
          <Button onClick={() => saveDraft()}>
            Create draft invoice
          </Button>
        </div>
      </details>
      {edit && (
        <div className="space-y-3 rounded border p-4">
          <h3 className="font-semibold">Edit draft invoice</h3>
          {edit.items.map((item, index) => (
            <div key={index} className="grid gap-2 sm:grid-cols-4">
              {["description", "quantity", "unitPrice", "discountAmount"].map((key) => (
                <label key={key} className="text-sm">
                  {{description:"Description",quantity:"Quantity",unitPrice:"Unit price",discountAmount:"Discount"}[key]}
                  <Input
                    value={item[key] ?? "0"}
                    onChange={(e) =>
                      setEdit({
                        ...edit,
                        items: edit.items.map((v, i) =>
                          i === index ? { ...v, [key]: e.target.value } : v,
                        ),
                      })
                    }
                  />
                </label>
              ))}
            </div>
          ))}
          <label className="block text-sm">
            Tax amount
            <Input
              value={edit.sstAmount || "0"}
              onChange={(e) => setEdit({ ...edit, sstAmount: e.target.value })}
            />
          </label>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() =>
                setEdit({
                  ...edit,
                  items: [
                    ...edit.items,
                    { description: "", quantity: 1, unitPrice: "0" },
                  ],
                })
              }
            >
              Add line
            </Button>
            <Button
              onClick={() =>
                run(async () => {
                  await api.patch(`/invoices/${edit.id}`, edit);
                  setEdit(null);
                })
              }
            >
              Save draft
            </Button>
            <Button variant="outline" onClick={() => setEdit(null)}>
              Cancel edit
            </Button>
          </div>
        </div>
      )}
      {rows.map((row) => (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded border p-4"
          key={row.id}
        >
          <div>
            <strong>
              {row.invoiceNo || "Draft invoice"} · {row.studentName || row.billToSnapshot?.name}
            </strong>
            <p className="text-sm">
              {row.grandTotal} {row.currency} · {row.status} · revision{" "}
              {row.revisionNo}
            </p>
            {row.amountPaid !== undefined && <p className="mt-1 text-xs text-muted-foreground">Paid {row.currency} {row.amountPaid} · Remaining {row.currency} {row.outstanding} · Credits {row.currency} {row.creditAmount}</p>}
            {row.applicationId && (
              <Link
                className="text-sm text-primary underline"
                to={`/students/${row.studentId}?tab=payment&tuitionApp=${row.applicationId}`}
              >
                Review payment proof and balance
              </Link>
            )}
          </div>
          <div className="flex gap-2">
            {row.pdfUrl&&row.studentId&&row.applicationId&&!row.claimId&&!['DRAFT','CANCELLED','AMENDED'].includes(row.status)&&<Button variant="outline" onClick={()=>run(async()=>{const r=await api.post(`/invoices/${row.id}/send`);setMessage(r.data.data.message);})}>Email student invoice</Button>}
            {row.pdfUrl && (
              <Button
                variant="outline"
                onClick={() => run(() => download(row))}
              >
                Download
              </Button>
            )}
            {row.paymentSectionId &&
              !["CANCELLED", "AMENDED", "PAID"].includes(row.status) && (
                <Button
                  variant="outline"
                  onClick={async () => {
                    const reason = await ask({ title: 'Cancel this invoice', inputLabel: 'Reason for invoice cancellation', required: true, confirmLabel: 'Cancel invoice', tone: 'danger' });
                    if (reason)
                      run(() =>
                        api.post(`/invoices/${row.id}/cancel`, { reason }),
                      );
                  }}
                >
                  Cancel invoice
                </Button>
              )}
            {row.status === "DRAFT" ? (
              <>
                {row.paymentSectionId && (
                  <Button
                    variant="outline"
                    onClick={() =>
                      setEdit({
                        ...row,
                        items: row.InvoiceItem.map((i) => ({ ...i })),
                      })
                    }
                  >
                    Edit draft
                  </Button>
                )}
                <Button
                  onClick={() =>
                    run(() => api.post(`/invoices/${row.id}/generate`))
                  }
                >
                  Issue invoice
                </Button>
              </>
            ) : (
              !["CANCELLED", "AMENDED"].includes(row.status) && (
                <>
                  {row.paymentSectionId && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        run(() => api.post(`/invoices/${row.id}/amend`))
                      }
                    >
                      Create revision
                    </Button>
                  )}
                </>
              )
            )}
          </div>
        </div>
      ))}
      {!loading && !rows.length && <p>No invoices yet.</p>}
      <div className="flex justify-between">
        <Button
          variant="outline"
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <span>{total} invoices</span>
        <Button
          variant="outline"
          disabled={rows.length < 20}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
      </fieldset>
    </div>
  );
}
