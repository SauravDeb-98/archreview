import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listReviews, createReview } from "../lib/api";
import { StatusBadge, ReviewStatusBadge } from "../components/StatusBadge";
import { ENGAGEMENT_TYPES, DATA_CLASSIFICATIONS, HOSTING_MODELS } from "../types";
import { Plus, FileText, ChevronRight } from "lucide-react";

export default function Home() {
  const navigate = useNavigate();
  const [reviews, setReviews] = useState<any[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    vendor_name: "",
    requester: "",
    review_date: new Date().toISOString().slice(0, 10),
    vendor_url: "",
    engagement_type: "new_vendor",
    data_classification: "Confidential",
    hosting_model: "SaaS",
    regions: "",
    integration_type: "",
    scope_notes: "",
  });

  useEffect(() => {
    listReviews()
      .then(setReviews)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const review = await createReview({
        ...form,
        vendor_url: form.vendor_url || null,
        regions: form.regions || null,
        integration_type: form.integration_type || null,
        scope_notes: form.scope_notes || null,
      });
      navigate(`/review/${review.id}`);
    } catch (e: any) {
      setError(e.message);
      setSubmitting(false);
    }
  };

  const set = (field: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [field]: e.target.value }));

  const inputCls = "block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500";
  const labelCls = "block text-sm font-medium text-slate-700 mb-1";

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Architecture Reviews</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Conduct vendor/third-party architecture assessments
          </p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" /> New Review
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 mb-8">
          <h2 className="text-lg font-semibold text-slate-800 mb-4">Step 1: Intake Questionnaire</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Vendor / Product Name *</label>
              <input className={inputCls} value={form.vendor_name} onChange={set("vendor_name")} required />
            </div>
            <div>
              <label className={labelCls}>Review Requester / Business Owner *</label>
              <input className={inputCls} value={form.requester} onChange={set("requester")} required />
            </div>
            <div>
              <label className={labelCls}>Review Date *</label>
              <input type="date" className={inputCls} value={form.review_date} onChange={set("review_date")} required />
            </div>
            <div>
              <label className={labelCls}>Vendor Website URL (optional)</label>
              <input className={inputCls} value={form.vendor_url} onChange={set("vendor_url")} placeholder="https://..." />
            </div>
            <div>
              <label className={labelCls}>Engagement Type *</label>
              <select className={inputCls} value={form.engagement_type} onChange={set("engagement_type")}>
                {ENGAGEMENT_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Data Classification *</label>
              <select className={inputCls} value={form.data_classification} onChange={set("data_classification")}>
                {DATA_CLASSIFICATIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Hosting Model *</label>
              <select className={inputCls} value={form.hosting_model} onChange={set("hosting_model")}>
                {HOSTING_MODELS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Deployment Regions</label>
              <input className={inputCls} value={form.regions} onChange={set("regions")} placeholder="e.g. us-east-1, eu-west-1" />
            </div>
            <div>
              <label className={labelCls}>Integration Type</label>
              <input className={inputCls} value={form.integration_type} onChange={set("integration_type")} placeholder="e.g. API, SFTP" />
            </div>
          </div>
          <div className="mt-4">
            <label className={labelCls}>Scope Notes</label>
            <textarea className={inputCls} rows={3} value={form.scope_notes} onChange={set("scope_notes")} placeholder="What part of the architecture is in scope for this review?" />
          </div>
          <div className="flex items-center gap-3 mt-5">
            <button type="submit" disabled={submitting} className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-sm">
              {submitting ? "Creating..." : "Create Review & Continue"}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="text-sm text-slate-500 hover:text-slate-700">
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-4">{error}</div>
      )}

      {loading ? (
        <div className="text-center py-16 text-slate-400">Loading...</div>
      ) : reviews.length === 0 ? (
        <div className="text-center py-20">
          <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-lg">No reviews yet</p>
          <p className="text-slate-400 text-sm mt-1">Click "New Review" to get started</p>
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((r) => (
            <div
              key={r.id}
              onClick={() =>
                r.status === "draft" ? navigate(`/review/${r.id}`) : navigate(`/review/${r.id}/results`)
              }
              className="bg-white rounded-xl shadow-sm border border-slate-200 px-5 py-4 flex items-center justify-between hover:border-blue-300 hover:shadow transition-all cursor-pointer group"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-3 mb-1">
                  <h3 className="font-semibold text-slate-800 truncate">{r.vendorName}</h3>
                  <ReviewStatusBadge status={r.status} />
                  {r.overallStatus && <StatusBadge status={r.overallStatus} />}
                </div>
                <p className="text-sm text-slate-500 truncate">
                  {r.requester} · {r.reviewDate} · {r.engagementType.replace(/_/g, " ")}
                </p>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-blue-500 transition-colors flex-shrink-0 ml-4" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
