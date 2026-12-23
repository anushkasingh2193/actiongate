import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { Request } from "express";

const url = process.env.SUPABASE_URL ?? "https://jxewpvovzzknanpfllwv.supabase.co";
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_Bs5uWcInIt-BjSzdptPzxg_r1SLuKBq";

export interface AuthContext { user: User; client: SupabaseClient }

export async function authContext(req: Request): Promise<AuthContext | undefined> {
  const token = req.header("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return undefined;
  const client = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new Error("Invalid or expired Supabase session");
  return { user: data.user, client };
}

export function toApiPolicy(row: Record<string, unknown>) {
  return {
    maxSingleSpend: row.max_single_spend,
    maxSessionSpend: row.max_session_spend,
    maxEmailsPerMin: row.max_emails_per_min,
    blockedDomains: row.blocked_domains,
    sensitiveFiles: row.sensitive_files,
    requireApprovalTools: row.require_approval_for,
  };
}

export function toDatabasePolicy(policy: { maxSingleSpend:number; maxSessionSpend:number; maxEmailsPerMin:number; blockedDomains:string[]; sensitiveFiles:string[]; requireApprovalTools:string[] }) {
  return {
    max_single_spend: policy.maxSingleSpend,
    max_session_spend: policy.maxSessionSpend,
    max_emails_per_min: policy.maxEmailsPerMin,
    blocked_domains: policy.blockedDomains,
    sensitive_files: policy.sensitiveFiles,
    require_approval_for: policy.requireApprovalTools,
  };
}
