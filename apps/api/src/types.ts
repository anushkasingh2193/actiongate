export type Decision = "ALLOW" | "BLOCK" | "NEEDS_APPROVAL";
export type EventType = "INTERCEPTED" | "ALLOWED" | "BLOCKED" | "APPROVED" | "DENIED" | "EXECUTED" | "TAMPER_DETECTED" | "SESSION_KILLED";

export interface Policy {
  maxSingleSpend: number;
  maxSessionSpend: number;
  maxEmailsPerMin: number;
  blockedDomains: string[];
  sensitiveFiles: string[];
  requireApprovalTools: string[];
}

export interface Session {
  id: string;
  status: "active" | "frozen";
  spentSoFar: number;
  actionCount: number;
  createdAt: string;
  emailTimestamps: number[];
  source?: string;
}

export interface ActionRequest {
  id: string;
  sessionId: string;
  toolName: string;
  args: Record<string, unknown>;
  riskScore: number;
  previewText: string;
  status: "allowed" | "pending" | "approved" | "denied" | "blocked" | "executed";
  decision: Decision;
  observedDecision?: Decision;
  reasons: string[];
  riskBreakdown: Array<{ label: string; points: number }>;
  approvalNonce?: string;
  expiresAt?: string;
}

export interface LedgerEntry {
  id: string;
  actionRequestId?: string;
  eventType: EventType;
  payload: Record<string, unknown>;
  prevHash: string;
  currentHash: string;
  createdAt: string;
}
