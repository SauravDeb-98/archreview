import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import * as api from "../lib/api";
import { DOCUMENT_CATEGORIES } from "../types";
import { Upload, FileText, Globe, Play, Trash2, AlertTriangle, Check, Loader2 } from "lucide-react";

type Tab = "documents" | "questionnaire" | "website" | "analyze";

export default function ReviewWizard() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [review, setReview] = useState<any>(null);
  const [tab, setTab] = useState<Tab>("documents");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    api.getReview(id).then(setReview).catch((e) => setError(e.message));
  }, [id]);

  if (!review) return <div className="text-center py-16 text-slate-400">{error || "Loading..."}</div>;

  const tabs: { key: Tab; label: string; icon: any }[] = [
    { key: "documents", label: "Upload Documents", icon: Upload },
    { key: "questionnaire", label: "Questionnaire", icon: FileText },
    { key: "website", label: "Vendor Website", icon: Globe },
    { key: "analyze", label: "Run Analysis", icon: Play },
  ];

  return (
    <div>
      <div className="mb-5">
        <button onClick={() => navigate("/")} className="text-sm text-blue-600 hover:underline mb-2">
          &larr; All Reviews
        </button>
        <h1 className="text-xl font-bold text-slate-800">{review.vendorName}</h1>
        <p className="text-sm text-slate-500">{review.requester} · {review.reviewDate}</p>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-4">{error}</div>}

      <div className="flex gap-1 border-b border-slate-200 mb-6">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === t.key
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "documents" && <DocumentsTab reviewId={id!} />}
      {tab === "questionnaire" && <QuestionnaireTab reviewId={id!} />}
      {tab === "website" && <WebsiteTab reviewId={id!} />}
      {tab === "analyze" && <AnalyzeTab reviewId={id!} navigate={navigate} />}
    </div>
  );
}

// ===================== DOCUMENTS TAB =====================
function DocumentsTab({ reviewId }: { reviewId: string }) {
  const [docs, setDocs] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const [category, setCategory] = useState(DOCUMENT_CATEGORIES[0].value);
  const [error, setError] = useState("");

  const refresh = () => api.listDocuments(reviewId).then(setDocs);
  useEffect(() => { refresh(); }, [reviewId]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      await api.uploadDocument(reviewId, file, category);
      await refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleDelete = async (docId: string) => {
    await api.deleteDocument(docId);
    await refresh();
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const selectCls = "rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
      <h2 className="text-lg font-semibold text-slate-800 mb-1">Step 2: Upload Documents</h2>
      <p className="text-sm text-slate-500 mb-5">Upload architecture diagrams, vendor questionnaires, network docs, and other supporting evidence (.pdf, .docx, .xlsx, .csv).</p>

      <div className="flex flex-wrap items-end gap-3 mb-6">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={selectCls}>
            {DOCUMENT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>
        <label className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${uploading ? "bg-slate-200 text-slate-500" : "bg-blue-600 text-white hover:bg-blue-700"} shadow-sm`}>
          <Upload className="w-4 h-4" />
          {uploading ? "Uploading..." : "Choose File"}
          <input type="file" accept=".pdf,.docx,.xlsx,.csv,.xls" onChange={handleUpload} className="hidden" disabled={uploading} />
        </label>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-4">{error}</div>}

      {docs.length === 0 ? (
        <div className="text-center py-10 text-slate-400">No documents uploaded yet</div>
      ) : (
        <div className="space-y-2">
          {docs.map((doc) => (
            <div key={doc.id} className="flex items-center gap-3 border border-slate-100 rounded-lg px-4 py-3 bg-slate-50">
              <FileText className="w-5 h-5 text-slate-400 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-700 truncate">{doc.filename}</p>
                <p className="text-xs text-slate-400">
                  {DOCUMENT_CATEGORIES.find((c) => c.value === doc.category)?.label || doc.category} · {formatSize(doc.fileSize)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {doc.parseStatus === "ok" && <Check className="w-4 h-4 text-green-500" />}
                {doc.parseStatus === "error" && (
                  <span className="text-xs text-red-500 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> {doc.parseError || "Parse error"}
                  </span>
                )}
                {doc.parseStatus === "empty" && (
                  <span className="text-xs text-amber-600 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> Unreadable
                  </span>
                )}
                <button onClick={() => handleDelete(doc.id)} className="p-1 text-slate-400 hover:text-red-500 transition-colors">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ===================== QUESTIONNAIRE TAB =====================
function QuestionnaireTab({ reviewId }: { reviewId: string }) {
  const [items, setItems] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [error, setError] = useState("");

  const refresh = () => api.listQuestionnaire(reviewId).then(setItems);
  useEffect(() => { refresh(); }, [reviewId]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      await api.uploadQuestionnaire(reviewId, file);
      await refresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handlePaste = async () => {
    if (!pasteText.trim()) return;
    setError("");
    try {
      await api.pasteQuestionnaire(reviewId, pasteText);
      setPasteText("");
      setPasteMode(false);
      await refresh();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleItemEdit = async (id: string, field: string, value: string) => {
    await api.updateQuestionnaireItem(id, { [field]: value });
    await refresh();
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
      <h2 className="text-lg font-semibold text-slate-800 mb-1">Step 3: Vendor Questionnaire Responses</h2>
      <p className="text-sm text-slate-500 mb-5">Upload a questionnaire spreadsheet (with Q&A columns) or paste Q&A text directly.</p>

      <div className="flex flex-wrap gap-3 mb-6">
        <label className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold cursor-pointer shadow-sm ${uploading ? "bg-slate-200 text-slate-500" : "bg-blue-600 text-white hover:bg-blue-700"} transition-colors`}>
          <Upload className="w-4 h-4" /> {uploading ? "Uploading..." : "Upload Questionnaire (.xlsx/.csv)"}
          <input type="file" accept=".xlsx,.csv,.xls" onChange={handleUpload} className="hidden" disabled={uploading} />
        </label>
        <button onClick={() => setPasteMode(!pasteMode)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-sm">
          Paste Q&A Text
        </button>
      </div>

      {pasteMode && (
        <div className="mb-5">
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            rows={8}
            className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder={"Q: Does your platform support SSO?\nA: Yes, we support SAML 2.0 and OIDC.\n\nQ: Is data encrypted at rest?\nA: Yes, using AES-256."}
          />
          <button onClick={handlePaste} className="mt-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 shadow-sm">
            Parse & Add
          </button>
        </div>
      )}

      {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-4">{error}</div>}

      {items.length === 0 ? (
        <div className="text-center py-10 text-slate-400">No questionnaire items yet</div>
      ) : (
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-100">
                <th className="text-left px-4 py-2.5 font-medium text-slate-600 w-8">#</th>
                <th className="text-left px-4 py-2.5 font-medium text-slate-600">Question</th>
                <th className="text-left px-4 py-2.5 font-medium text-slate-600">Vendor Response</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, i) => (
                <tr key={item.id} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="px-4 py-2 text-slate-400">{i + 1}</td>
                  <td className="px-4 py-2 align-top">
                    <div
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={(e) => handleItemEdit(item.id, "question", e.currentTarget.textContent || "")}
                      className="outline-none focus:ring-1 focus:ring-blue-200 rounded px-1 -mx-1"
                    >
                      {item.question}
                    </div>
                  </td>
                  <td className="px-4 py-2 align-top">
                    <div
                      contentEditable
                      suppressContentEditableWarning
                      onBlur={(e) => handleItemEdit(item.id, "vendor_response", e.currentTarget.textContent || "")}
                      className="outline-none focus:ring-1 focus:ring-blue-200 rounded px-1 -mx-1 text-slate-600"
                    >
                      {item.vendorResponse || "—"}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ===================== WEBSITE TAB =====================
function WebsiteTab({ reviewId }: { reviewId: string }) {
  const [url, setUrl] = useState("");
  const [extracts, setExtracts] = useState<any[]>([]);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    api.listWebsiteExtracts(reviewId).then(setExtracts);
  }, [reviewId]);

  const handleFetch = async () => {
    if (!url.trim()) return;
    setFetching(true);
    setError("");
    try {
      const res = await api.fetchWebsite(reviewId, url);
      setResult(res);
      const exts = await api.listWebsiteExtracts(reviewId);
      setExtracts(exts);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setFetching(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
      <h2 className="text-lg font-semibold text-slate-800 mb-1">Step 4: Vendor Website (Optional)</h2>
      <p className="text-sm text-slate-500 mb-5">
        Enter the vendor's URL to automatically fetch public security/trust/architecture information. This is treated as supplementary evidence only.
      </p>

      <div className="flex gap-3 mb-5">
        <input
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://vendor.example.com"
          className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          onClick={handleFetch}
          disabled={fetching || !url.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-sm"
        >
          {fetching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
          {fetching ? "Fetching..." : "Fetch & Crawl"}
        </button>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-4">{error}</div>}

      {result?.errors?.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-700 text-sm px-4 py-3 rounded-lg mb-4">
          <p className="font-medium mb-1">Some pages could not be fetched:</p>
          {result.errors.map((e: string, i: number) => <p key={i}>{e}</p>)}
        </div>
      )}

      {extracts.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-700">{extracts.length} page(s) fetched:</p>
          {extracts.map((ext) => (
            <div key={ext.id} className="border border-slate-100 rounded-lg px-4 py-3 bg-slate-50">
              <p className="text-sm font-medium text-slate-700">{ext.title || ext.url}</p>
              <p className="text-xs text-slate-400 truncate">{ext.url}</p>
              {ext.fetchStatus === "error" && (
                <p className="text-xs text-red-500 mt-1">{ext.fetchError}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ===================== ANALYZE TAB =====================
function AnalyzeTab({ reviewId, navigate }: { reviewId: string; navigate: any }) {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");

  const handleAnalyze = async () => {
    setRunning(true);
    setError("");
    setProgress("Gathering evidence from documents, questionnaire, and website...");
    try {
      // Simulate progress messages since the API call is a single long request
      const progressTimer = setInterval(() => {
        setProgress((p) => {
          if (p.includes("Gathering")) return "Summarizing large documents...";
          if (p.includes("Summarizing")) return "Running architecture review against rubric...";
          if (p.includes("Running")) return "Generating findings and remediation steps...";
          return "Almost done...";
        });
      }, 8000);

      await api.runAnalysis(reviewId);
      clearInterval(progressTimer);
      navigate(`/review/${reviewId}/results`);
    } catch (err: any) {
      setError(err.message);
      setRunning(false);
    }
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
      <h2 className="text-lg font-semibold text-slate-800 mb-1">Step 5: Run Architecture Review</h2>
      <p className="text-sm text-slate-500 mb-5">
        This will analyze all uploaded documents, questionnaire responses, and vendor website content against the fixed architecture review rubric. The analysis typically takes 15-60 seconds.
      </p>

      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6 text-sm text-blue-800">
        <p className="font-semibold mb-2">Rubric categories assessed:</p>
        <ol className="list-decimal list-inside space-y-1 text-blue-700">
          <li>System/Solution Architecture Overview</li>
          <li>Data Flow & Data Architecture</li>
          <li>Network Architecture & Segmentation</li>
          <li>Integration & Interface Architecture</li>
          <li>Identity & Access Architecture</li>
          <li>Resilience & Availability Architecture</li>
          <li>Hosting & Infrastructure Architecture</li>
          <li>Encryption Architecture</li>
        </ol>
        <p className="mt-3 text-blue-600 text-xs italic">
          Only architecture-relevant findings are produced. Legal, pricing, and general compliance content is excluded.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg mb-4">{error}</div>
      )}

      {running ? (
        <div className="flex flex-col items-center py-10">
          <Loader2 className="w-10 h-10 text-blue-500 animate-spin mb-4" />
          <p className="text-slate-600 font-medium">{progress}</p>
          <p className="text-sm text-slate-400 mt-1">This may take up to a minute...</p>
        </div>
      ) : (
        <button
          onClick={handleAnalyze}
          className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-6 py-3 text-sm font-semibold text-white hover:bg-green-700 transition-colors shadow-sm"
        >
          <Play className="w-5 h-5" /> Run Architecture Review Analysis
        </button>
      )}
    </div>
  );
}
