/**
 * Pinecone vector database adapter using the official Pinecone REST API
 * with integrated inference (`records/namespaces/:ns/upsert` and `/search`).
 * Strictly isolates every user inside their own `user_<userId>` namespace.
 */

export interface PineconeRecord {
  id: string;
  text: string;
  category?: string;
}

export interface PineconeSearchHit {
  id: string;
  score: number;
  text: string;
  category?: string;
}

function getPineconeConfig(): { apiKey: string; host: string } | null {
  const apiKey = process.env.PINECONE_API_KEY?.trim();
  const host = process.env.PINECONE_INDEX_HOST?.trim().replace(/\/+$/, "");
  if (!apiKey || !host) return null;
  return { apiKey, host: host.startsWith("http") ? host : `https://${host}` };
}

export function isPineconeConfigured(): boolean {
  return Boolean(getPineconeConfig());
}

function userNamespace(userId: string): string {
  const safe = userId.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);
  return `user_${safe || "default"}`;
}

export async function upsertPineconeRecords(
  userId: string,
  records: PineconeRecord[],
): Promise<{ ok: boolean; upserted: number; error?: string }> {
  const cfg = getPineconeConfig();
  if (!cfg) return { ok: false, upserted: 0, error: "Pinecone is not configured" };

  const ns = userNamespace(userId);
  const ndjson = records
    .slice(0, 50)
    .map((r) =>
      JSON.stringify({
        _id: r.id.slice(0, 100),
        text: r.text.slice(0, 2000),
        category: (r.category || "note").slice(0, 40),
      }),
    )
    .join("\n");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${cfg.host}/records/namespaces/${encodeURIComponent(ns)}/upsert`, {
      method: "POST",
      headers: {
        "Api-Key": cfg.apiKey,
        "Content-Type": "application/x-ndjson",
        "X-Pinecone-API-Version": "2025-01",
      },
      signal: controller.signal,
      body: ndjson,
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, upserted: 0, error: `Pinecone returned HTTP ${res.status}` };
    }
    return { ok: true, upserted: Math.min(records.length, 50) };
  } catch {
    clearTimeout(timer);
    return { ok: false, upserted: 0, error: "Pinecone upsert failed" };
  }
}

export async function searchPineconeRecords(
  userId: string,
  query: string,
  topK = 5,
): Promise<{ ok: boolean; hits: PineconeSearchHit[]; error?: string }> {
  const cfg = getPineconeConfig();
  if (!cfg) return { ok: false, hits: [], error: "Pinecone is not configured" };

  const ns = userNamespace(userId);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${cfg.host}/records/namespaces/${encodeURIComponent(ns)}/search`, {
      method: "POST",
      headers: {
        "Api-Key": cfg.apiKey,
        "Content-Type": "application/json",
        "X-Pinecone-API-Version": "2025-01",
      },
      signal: controller.signal,
      body: JSON.stringify({
        query: {
          inputs: { text: query.slice(0, 500) },
          top_k: Math.max(1, Math.min(20, topK)),
        },
        fields: ["text", "category"],
      }),
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, hits: [], error: `Pinecone returned HTTP ${res.status}` };
    }
    const json: any = await res.json();
    const rawHits: any[] = json?.result?.hits ?? [];
    const hits: PineconeSearchHit[] = rawHits.map((h) => ({
      id: String(h?._id || ""),
      score: Number(h?._score || 0),
      text: String(h?.fields?.text || ""),
      category: h?.fields?.category ? String(h.fields.category) : undefined,
    }));
    return { ok: true, hits };
  } catch {
    clearTimeout(timer);
    return { ok: false, hits: [], error: "Pinecone search failed" };
  }
}
