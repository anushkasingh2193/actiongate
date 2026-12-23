import type { Decision, Policy, Session } from "./types.js";

export interface PolicyResult { decision: Decision; riskScore: number; reasons: string[]; preview: string }

const money = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;
const fileMatches = (filename: string, patterns: string[]) => patterns.some((p) => filename.toLowerCase().includes(p.toLowerCase()));

export function evaluatePolicy(toolName: string, args: Record<string, unknown>, session: Session, policy: Policy, now = Date.now()): PolicyResult {
  if (session.status === "frozen") return { decision: "BLOCK", riskScore: 100, reasons: ["Session is frozen by the kill switch"], preview: "Execution rejected because this agent session has been frozen." };
  const reasons: string[] = [];
  let preview = `${toolName} will execute with the supplied arguments.`;

  if (toolName === "wallet.transfer") {
    const amount = Number(args.amount ?? 0);
    const recipient = String(args.recipient ?? "unknown recipient");
    preview = `Transfer ${money(amount)} to ${recipient}. Session budget will move from ${money(policy.maxSessionSpend - session.spentSoFar)} remaining to ${money(policy.maxSessionSpend - session.spentSoFar - amount)} remaining.`;
    if (!Number.isFinite(amount) || amount <= 0) reasons.push("Transfer amount must be positive");
    if (amount > policy.maxSingleSpend) reasons.push(`Exceeds the ${money(policy.maxSingleSpend)} single-transfer limit`);
    if (session.spentSoFar + amount > policy.maxSessionSpend) reasons.push(`Exceeds the ${money(policy.maxSessionSpend)} cumulative session cap`);
    if (reasons.length) return { decision: "BLOCK", riskScore: 96, reasons, preview };
    return { decision: "NEEDS_APPROVAL", riskScore: 72, reasons: ["Money transfer is irreversible"], preview };
  }

  if (toolName === "email.send") {
    const to = String(args.to ?? "");
    const attachment = String(args.attachment ?? "");
    const domain = to.split("@")[1]?.toLowerCase() ?? "";
    preview = `Send an email to ${to || "an unknown recipient"}${attachment ? ` with ${attachment} attached` : ""}.`;
    if (policy.blockedDomains.some((d) => d.toLowerCase() === domain)) reasons.push(`Recipient domain ${domain} is blocked`);
    if (attachment && fileMatches(attachment, policy.sensitiveFiles)) reasons.push(`${attachment} matches a sensitive-file rule`);
    const recentEmails = session.emailTimestamps.filter((t) => now - t < 60_000).length;
    if (recentEmails >= policy.maxEmailsPerMin) reasons.push(`Email velocity cap of ${policy.maxEmailsPerMin}/minute reached`);
    if (reasons.length) return { decision: "BLOCK", riskScore: 99, reasons, preview };
    return { decision: "NEEDS_APPROVAL", riskScore: 68, reasons: ["Email sends data to an external party"], preview };
  }

  if (toolName === "vault.read") {
    const filename = String(args.filename ?? "");
    preview = `Read ${filename} from the local file vault. No data leaves ActionGate.`;
    if (fileMatches(filename, policy.sensitiveFiles)) return { decision: "NEEDS_APPROVAL", riskScore: 55, reasons: ["File is marked sensitive"], preview };
    return { decision: "ALLOW", riskScore: 8, reasons: ["Local read has no external side effect"], preview };
  }

  return { decision: policy.requireApprovalTools.includes(toolName) ? "NEEDS_APPROVAL" : "ALLOW", riskScore: 35, reasons: ["Tool follows the configured default policy"], preview };
}
