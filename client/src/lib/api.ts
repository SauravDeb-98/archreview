const BASE = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options?.headers },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// Reviews
export const listReviews = () => request<any[]>("/reviews");
export const getReview = (id: string) => request<any>(`/reviews/${id}`);
export const createReview = (data: any) =>
  request<any>("/reviews", { method: "POST", body: JSON.stringify(data) });
export const updateReview = (id: string, data: any) =>
  request<any>(`/reviews/${id}`, { method: "PATCH", body: JSON.stringify(data) });

// Documents
export const listDocuments = (reviewId: string) =>
  request<any[]>(`/reviews/${reviewId}/documents`);
export const uploadDocument = async (reviewId: string, file: File, category: string) => {
  const form = new FormData();
  form.append("file", file);
  form.append("category", category);
  const res = await fetch(`${BASE}/reviews/${reviewId}/documents`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || "Upload failed");
  }
  return res.json();
};
export const deleteDocument = (id: string) =>
  request<void>(`/documents/${id}`, { method: "DELETE" });

// Questionnaire
export const listQuestionnaire = (reviewId: string) =>
  request<any[]>(`/reviews/${reviewId}/questionnaire`);
export const uploadQuestionnaire = async (reviewId: string, file: File) => {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE}/reviews/${reviewId}/questionnaire/upload`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || "Upload failed");
  }
  return res.json();
};
export const pasteQuestionnaire = (reviewId: string, text: string) =>
  request<any>(`/reviews/${reviewId}/questionnaire/paste`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
export const updateQuestionnaireItem = (id: string, data: any) =>
  request<any>(`/questionnaire/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
export const deleteQuestionnaireItem = (id: string) =>
  request<void>(`/questionnaire/${id}`, { method: "DELETE" });

// Website
export const listWebsiteExtracts = (reviewId: string) =>
  request<any[]>(`/reviews/${reviewId}/website`);
export const fetchWebsite = (reviewId: string, url: string) =>
  request<any>(`/reviews/${reviewId}/website/fetch`, {
    method: "POST",
    body: JSON.stringify({ url }),
  });

// Analysis
export const runAnalysis = (reviewId: string) =>
  request<any>(`/reviews/${reviewId}/analyze`, { method: "POST" });

// Findings
export const listFindings = (reviewId: string) =>
  request<any[]>(`/reviews/${reviewId}/findings`);
export const updateFinding = (id: string, data: any) =>
  request<any>(`/findings/${id}`, { method: "PATCH", body: JSON.stringify(data) });
export const finalizeReview = (reviewId: string) =>
  request<any>(`/reviews/${reviewId}/finalize`, { method: "PATCH" });

// Export URLs (direct download, not JSON)
export const exportPdfUrl = (reviewId: string) => `${BASE}/reviews/${reviewId}/export/pdf`;
export const exportDocxUrl = (reviewId: string) => `${BASE}/reviews/${reviewId}/export/docx`;
