export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let token: string | undefined;
  if (typeof window !== "undefined") {
    const { getSupabase } = await import("./supabase");
    token = (await getSupabase().auth.getSession()).data.session?.access_token;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(`${API_URL}${path}`, { ...init, signal: init?.signal ?? controller.signal, credentials: "include", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init?.headers }, cache: "no-store" });
    const text = await response.text();
    let body: { error?: string } & T;
    try { body = JSON.parse(text) as { error?: string } & T; }
    catch { throw new Error("The gateway returned an unreadable response. Please try again."); }
    if (!response.ok) throw new Error(body.error ?? `The gateway could not complete this action (${response.status}).`);
    return body as T;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw new Error("The gateway did not respond. Nothing was executed—please try again.");
    throw error;
  } finally { clearTimeout(timeout); }
}

export type Decision = "ALLOW" | "BLOCK" | "NEEDS_APPROVAL";
export interface ActionRequest { id: string; sessionId: string; toolName: string; args: Record<string, unknown>; riskScore: number; previewText: string; status: string; decision: Decision; observedDecision?: Decision; reasons: string[]; riskBreakdown: Array<{label:string;points:number}>; expiresAt?:string }
export interface Session { id: string; status: "active" | "frozen"; spentSoFar: number; actionCount: number; createdAt: string; source?: string }
export interface LedgerEntry { id: string; actionRequestId?: string; eventType: string; payload: Record<string, unknown>; prevHash: string; currentHash: string; createdAt: string }
