import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import * as api from "../lib/api";
import { StatusBadge, ReviewStatusBadge } from "../components/StatusBadge";
import { FINDING_STATUSES } from "../types";
import { Download, FileText, Edit3, Check, X, Loader2, ChevronRight, RefreshCw } from "lucide-react";

export default function ReviewResults() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [review, setReview] = useState<any>(null);
  const [findings, setFindings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);

  const refresh = async () => {
    try {
      const [r, f] = await Promise.all([
        api.getReview(id!),
        api.listFindings(id!),
      ]);
      setReview(r);
      setFindings(f);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, [id]);

  const handleFinalize = async () => {
    await api.finalizeReview(id!);
    await refresh();
  };

  const download = async (type: "pdf" | "docx") => {
    const setter = type === "pdf" ? setExportingPdf : setExportingDocx;
    setter(true);
    try {
      const url = type === "pdf" ? api.exportPdfUrl(id!) : api.exportDocxUrl(id!);
      const res = await fetch(url);
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `ArchReview_${review?.vendorName?.replace(/\s+/g, "_") || "report"}.${type}`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setter(false);
    }
  };

  if (loading) return <div className="text-center py-16 text-slate-400">Loading findings...</div>;
  if (!review) return <div className="text-center py-16 text-red-500">{error || "Review not found"}</div>;

  const statusCounts = findings.reduce((acc, f) => {
    acc[f.status] = (acc[f.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <button onClick={() => navigate("/")} className="text-sm text-blue-600 hover:underline mb-2">
          &larr; All Reviews
        </button>
        <div className="flex items-start justify-between flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-bold text-slate-800">{review.vendorName}</h1>
              <ReviewStatusBadge status={review.status} />
            </div>
            <p className="text-sm text-slate-500">{review.requester} · {review.reviewDate}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => navigate(`/review/${id}`)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 shadow-sm"
            >
              <RefreshCw className="w-4 h-4" /> Re-analyze
            </button>
            {review.status !== "finalized" && (
              <button
                onClick={handleFinalize}
                className="inline-flex items-center gap-1.5 rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-sm font-medium text-green-700 hover:bg-green-100 shadow-sm"
              >
                <Check className="w-4 h-4" /> Finalize
              </button>
            )}
            <button
              onClick={() => download("pdf")}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50 shadow-sm"
            >
              {exportingPdf ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} PDF
            </button>
            <button
              onClick={() => download("docx")}
              disabled={exportingDocx}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 shadow-sm"
            >
              {exportingDocx ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Word
            </button>
          </div>
        </div>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-4">{error}</div>}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 mb-6">
        <div className="bg-white border border-slate-200 rounded-lg p-3 text-center shadow-sm">
          <p className="text-xs text-slate-500 mb-1">Overall</p>
          <StatusBadge status={review.overallStatus || "Insufficient Evidence"} />
        </div>
        {Object.entries(statusCounts).map(([status, count]) => (
          <div key={status} className="bg-white border border-slate-200 rounded-lg p-3 text-center shadow-sm">
            <p className="text-xs text-slate-500 mb-1">{status}</p>
            <p className="text-lg font-bold text-slate-800">{count as number}</p>
          </div>
        ))}
      </div>

      {/* Findings */}
      <h2 className="text-lg font-semibold text-slate-800 mb-3">Findings by Category</h2>
      <div className="space-y-4">
        {findings.map((finding) => (
          <FindingCard key={finding.id} finding={finding} onSave={refresh} />
        ))}
      </div>
    </div>
  );
}

function FindingCard({ finding, onSave }: { finding: any; onSave: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    finding_text: finding.findingText,
    status: finding.status,
    pending_text: finding.pendingText,
    remediation_text: finding.remediationText,
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await api.updateFinding(finding.id, form);
      setEditing(false);
      await onSave();
    } catch {
      // stay in edit mode
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setForm({
      finding_text: finding.findingText,
      status: finding.status,
      pending_text: finding.pendingText,
      remediation_text: finding.remediationText,
    });
    setEditing(false);
  };

  const textareaCls = "block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className={`bg-white rounded-xl shadow-sm border ${editing ? "border-blue-300 ring-1 ring-blue-200" : "border-slate-200"} overflow-hidden transition-all`}>
      <div className="flex items-center justify-between px-5 py-3 bg-slate-50 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <h3 className="font-semibold text-slate-800 text-sm">{finding.category}</h3>
          <StatusBadge status={finding.status} />
          {finding.isUserEdited && (
            <span className="text-xs text-amber-600 font-medium">(edited)</span>
          )}
        </div>
        {!editing && (
          <button onClick={() => setEditing(true)} className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 font-medium">
            <Edit3 className="w-3.5 h-3.5" /> Edit
          </button>
        )}
      </div>

      <div className="px-5 py-4 space-y-4">
        {/* What was found */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">What Was Found</label>
          {editing ? (
            <textarea
              className={textareaCls}
              rows={3}
              value={form.finding_text}
              onChange={(e) => setForm({ ...form, finding_text: e.target.value })}
            />
          ) : (
            <p className="text-sm text-slate-700 whitespace-pre-wrap">{finding.findingText}</p>
          )}
          {finding.sourceRefs?.length > 0 && (
            <p className="text-xs text-slate-400 mt-1.5">
              Sources: {finding.sourceRefs.join("; ")}
            </p>
          )}
        </div>

        {/* Status (editable) */}
        {editing && (
          <div>
            <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Status</label>
            <select
              className="rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              {FINDING_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        )}

        {/* Pending */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Pending</label>
          {editing ? (
            <textarea
              className={textareaCls}
              rows={2}
              value={form.pending_text}
              onChange={(e) => setForm({ ...form, pending_text: e.target.value })}
            />
          ) : (
            <p className={`text-sm ${finding.pendingText ? "text-slate-700" : "text-slate-400"} whitespace-pre-wrap`}>
              {finding.pendingText || "None noted"}
            </p>
          )}
        </div>

        {/* Remediation */}
        <div>
          <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Remediation / Next Action</label>
          {editing ? (
            <textarea
              className={textareaCls}
              rows={2}
              value={form.remediation_text}
              onChange={(e) => setForm({ ...form, remediation_text: e.target.value })}
            />
          ) : (
            <p className={`text-sm ${finding.remediationText ? "text-slate-700" : "text-slate-400"} whitespace-pre-wrap`}>
              {finding.remediationText || "No further action needed"}
            </p>
          )}
        </div>

        {/* Edit actions */}
        {editing && (
          <div className="flex items-center gap-3 pt-1">
            <button
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 shadow-sm"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Save
            </button>
            <button onClick={handleCancel} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
              <X className="w-4 h-4" /> Cancel
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
