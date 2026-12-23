import type { Decision, Policy, Session } from "./types.js";

export interface PolicyResult { decision: Decision; riskScore: number; reasons: string[]; preview: string; breakdown: Array<{ label: string; points: number }> }

const money = (amount: number) => `₹${amount.toLocaleString("en-IN")}`;
const fileMatches = (filename: string, patterns: string[]) => patterns.some((p) => filename.toLowerCase().includes(p.toLowerCase()));

export function evaluatePolicy(toolName: string, args: Record<string, unknown>, session: Session, policy: Policy, now = Date.now()): PolicyResult {
  if (session.status === "frozen") return { decision: "BLOCK", riskScore: 100, reasons: ["Session is frozen by the kill switch"], preview: "Execution rejected because this agent session has been frozen.", breakdown: [{ label: "Kill switch active", points: 100 }] };
  const reasons: string[] = [];
  const breakdown: Array<{ label: string; points: number }> = [];
  let preview = `${toolName} will execute with the supplied arguments.`;

  if (toolName === "wallet.transfer") {
    const amount = Number(args.amount ?? 0);
    const recipient = String(args.recipient ?? "unknown recipient");
    preview = `Transfer ${money(amount)} to ${recipient}. Session budget will move from ${money(policy.maxSessionSpend - session.spentSoFar)} remaining to ${money(policy.maxSessionSpend - session.spentSoFar - amount)} remaining.`;
    breakdown.push({ label: "Irreversible money transfer", points: 30 }, { label: "External recipient", points: 25 });
    if (!Number.isFinite(amount) || amount <= 0) { reasons.push("Transfer amount must be positive"); breakdown.push({ label: "Invalid transfer amount", points: 45 }); }
    if (amount > policy.maxSingleSpend) { reasons.push(`Exceeds the ${money(policy.maxSingleSpend)} single-transfer limit`); breakdown.push({ label: "Single-payment limit exceeded", points: 40 }); }
    if (session.spentSoFar + amount > policy.maxSessionSpend) { reasons.push(`Exceeds the ${money(policy.maxSessionSpend)} cumulative session cap`); breakdown.push({ label: "Session budget exceeded", points: 45 }); }
    if (reasons.length) return { decision: "BLOCK", riskScore: Math.min(100, breakdown.reduce((sum, item) => sum + item.points, 0)), reasons, preview, breakdown };
    return { decision: "NEEDS_APPROVAL", riskScore: 55, reasons: ["Money transfer is irreversible"], preview, breakdown };
  }

  if (toolName === "email.send") {
    const to = String(args.to ?? "");
    const attachment = String(args.attachment ?? "");
    const domain = to.split("@")[1]?.toLowerCase() ?? "";
    preview = `Send an email to ${to || "an unknown recipient"}${attachment ? ` with ${attachment} attached` : ""}.`;
    breakdown.push({ label: "External recipient", points: 25 });
    if (policy.blockedDomains.some((d) => d.toLowerCase() === domain)) { reasons.push(`Recipient domain ${domain} is blocked`); breakdown.push({ label: "Blocked or unknown domain", points: 20 }); }
    if (attachment && fileMatches(attachment, policy.sensitiveFiles)) { reasons.push(`${attachment} matches a sensitive-file rule`); breakdown.push({ label: "Sensitive attachment", points: 40 }); }
    const recentEmails = session.emailTimestamps.filter((t) => now - t < 60_000).length;
    if (recentEmails >= policy.maxEmailsPerMin) { reasons.push(`Email velocity cap of ${policy.maxEmailsPerMin}/minute reached`); breakdown.push({ label: "High email velocity", points: 15 }); }
    if (reasons.length) return { decision: "BLOCK", riskScore: Math.min(100, breakdown.reduce((sum, item) => sum + item.points, 0)), reasons, preview, breakdown };
    return { decision: "NEEDS_APPROVAL", riskScore: 25, reasons: ["Email sends data to an external party"], preview, breakdown };
  }

  if (toolName === "vault.read") {
    const filename = String(args.filename ?? "");
    preview = `Read ${filename} from the local file vault. No data leaves ActionGate.`;
    if (fileMatches(filename, policy.sensitiveFiles)) return { decision: "NEEDS_APPROVAL", riskScore: 40, reasons: ["File is marked sensitive"], preview, breakdown: [{ label: "Sensitive file", points: 40 }] };
    return { decision: "ALLOW", riskScore: 8, reasons: ["Local read has no external side effect"], preview, breakdown: [{ label: "Local read only", points: 8 }] };
  }

  const needsApproval = policy.requireApprovalTools.includes(toolName);
  return { decision: needsApproval ? "NEEDS_APPROVAL" : "ALLOW", riskScore: needsApproval ? 35 : 10, reasons: ["Tool follows the configured default policy"], preview, breakdown: [{ label: needsApproval ? "Configured approval rule" : "Known low-risk tool", points: needsApproval ? 35 : 10 }] };
}
