import { URL } from "url";

export interface WebsiteExtract {
  url: string;
  title: string;
  content: string;
}

export interface WebsiteFetchResult {
  pages: WebsiteExtract[];
  errors: string[];
}

const RELEVANT_LINK_HINTS = ["security", "trust", "architecture", "docs", "documentation", "compliance"];
const FETCH_TIMEOUT_MS = 15_000;
const MAX_PAGES = 6; // root + up to 5 linked pages, keeps crawl bounded
const MAX_CONTENT_CHARS = 50_000;

function stripHtml(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : "";

  // Strip script/style blocks, then tags, then collapse whitespace.
  let text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (text.length > MAX_CONTENT_CHARS) {
    text = text.slice(0, MAX_CONTENT_CHARS) + "\n[... truncated ...]";
  }
  return { title, text };
}

function extractRelevantLinks(html: string, baseUrl: string): string[] {
  const links = new Set<string>();
  const anchorPattern = /<a\s+[^>]*href=["']([^"'#]+)["'][^>]*>(.*?)<\/a>/gis;
  let match: RegExpExecArray | null;
  while ((match = anchorPattern.exec(html)) !== null) {
    const href = match[1];
    const anchorText = match[2].replace(/<[^>]+>/g, "").toLowerCase();
    const hintMatch = RELEVANT_LINK_HINTS.some(
      (hint) => href.toLowerCase().includes(hint) || anchorText.includes(hint)
    );
    if (!hintMatch) continue;
    try {
      const resolved = new URL(href, baseUrl);
      if (resolved.hostname === new URL(baseUrl).hostname) {
        links.add(resolved.toString());
      }
    } catch {
      // ignore malformed hrefs
    }
  }
  return Array.from(links).slice(0, MAX_PAGES - 1);
}

async function fetchWithTimeout(url: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { "User-Agent": "ArchReview-Bot/1.0 (architecture review research)" },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      throw new Error(`Unsupported content-type: ${contentType}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Fetches the vendor's root page, then crawls up to one level deep into links whose
 * URL or anchor text suggests security/trust/architecture/docs content. Everything
 * returned here is treated as supplementary public evidence and labeled as such in
 * the final report — never as authoritative vendor-confirmed fact.
 */
export async function fetchVendorWebsite(rawUrl: string): Promise<WebsiteFetchResult> {
  const pages: WebsiteExtract[] = [];
  const errors: string[] = [];

  let normalizedUrl = rawUrl.trim();
  if (!/^https?:\/\//i.test(normalizedUrl)) {
    normalizedUrl = `https://${normalizedUrl}`;
  }

  let rootHtml: string;
  try {
    rootHtml = await fetchWithTimeout(normalizedUrl);
  } catch (err: any) {
    errors.push(`Failed to fetch ${normalizedUrl}: ${err?.message || "unknown error"}`);
    return { pages, errors };
  }

  const { title, text } = stripHtml(rootHtml);
  pages.push({ url: normalizedUrl, title: title || normalizedUrl, content: text });

  const linksToCrawl = extractRelevantLinks(rootHtml, normalizedUrl);
  for (const link of linksToCrawl) {
    try {
      const html = await fetchWithTimeout(link);
      const parsed = stripHtml(html);
      pages.push({ url: link, title: parsed.title || link, content: parsed.text });
    } catch (err: any) {
      errors.push(`Failed to fetch ${link}: ${err?.message || "unknown error"}`);
    }
  }

  return { pages, errors };
}
