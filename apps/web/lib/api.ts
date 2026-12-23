export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let token: string | undefined;
  if (typeof window !== "undefined") {
    const { getSupabase } = await import("./supabase");
    token = (await getSupabase().auth.getSession()).data.session?.access_token;
  }
  const response = await fetch(`${API_URL}${path}`, { ...init, credentials: "include", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init?.headers }, cache: "no-store" });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? `Request failed (${response.status})`);
  return body as T;
}

export type Decision = "ALLOW" | "BLOCK" | "NEEDS_APPROVAL";
export interface ActionRequest { id: string; sessionId: string; toolName: string; args: Record<string, unknown>; riskScore: number; previewText: string; status: string; decision: Decision; reasons: string[] }
export interface Session { id: string; status: "active" | "frozen"; spentSoFar: number; actionCount: number; createdAt: string; source?: string }
export interface LedgerEntry { id: string; actionRequestId?: string; eventType: string; payload: Record<string, unknown>; prevHash: string; currentHash: string; createdAt: string }
