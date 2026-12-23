import { randomUUID } from "node:crypto";
import { argsHash, mintApproval, verifyApproval } from "./security.js";
import { evaluatePolicy } from "./policy.js";
import { Store } from "./store.js";
import type { ActionRequest } from "./types.js";

export class Gateway {
  constructor(public store: Store) {}

  intercept(sessionId: string, toolName: string, args: Record<string, unknown>) {
    const session = this.store.sessions.get(sessionId);
    if (!session) throw new Error("Session not found");
    const result = evaluatePolicy(toolName, args, session, this.store.policy);
    const observedDecision = result.decision === "NEEDS_APPROVAL" && this.store.alwaysAllowedTools.has(toolName) ? "ALLOW" : result.decision;
    const effectiveDecision = this.store.shadowMode && observedDecision !== "ALLOW" ? "ALLOW" : observedDecision;
    const request: ActionRequest = {
      id: randomUUID(), sessionId, toolName, args, riskScore: result.riskScore, previewText: result.preview,
      status: effectiveDecision === "ALLOW" ? "allowed" : effectiveDecision === "BLOCK" ? "blocked" : "pending",
      decision: effectiveDecision, observedDecision, riskBreakdown: result.breakdown,
      reasons: this.store.alwaysAllowedTools.has(toolName) && result.decision === "NEEDS_APPROVAL" ? ["Allowed by a saved human approval. Hard safety limits still apply."] : this.store.shadowMode && observedDecision !== "ALLOW" ? [`Shadow mode: this action would have been ${observedDecision === "BLOCK" ? "blocked" : "sent for approval"}.`, ...result.reasons] : result.reasons,
    };
    if (effectiveDecision === "NEEDS_APPROVAL") request.expiresAt = new Date(Date.now() + 60_000).toISOString();
    this.store.requests.set(request.id, request);
    session.actionCount++;
    this.store.append("INTERCEPTED", { toolName, argsHash: argsHash(args), decision: effectiveDecision, observedDecision, shadowMode: this.store.shadowMode }, request.id);
    if (effectiveDecision === "ALLOW" || effectiveDecision === "BLOCK") {
      this.store.append(effectiveDecision === "ALLOW" ? "ALLOWED" : "BLOCKED", { reasons: request.reasons, riskScore: result.riskScore, observedDecision }, request.id);
    }
    return request;
  }

  approve(requestId: string) {
    const request = this.store.requests.get(requestId);
    if (!request || request.status !== "pending") throw new Error("Request is not pending approval");
    if (request.expiresAt && new Date(request.expiresAt).getTime() <= Date.now()) { request.status = "denied"; this.store.append("DENIED", { reason: "Approval timed out after 60 seconds" }, request.id); throw new Error("Approval expired and was automatically denied"); }
    const signed = mintApproval({ requestId, toolName: request.toolName, argsHash: argsHash(request.args) });
    request.status = "approved"; request.approvalNonce = signed.claims.nonce; request.expiresAt = signed.claims.expiresAt;
    this.store.append("APPROVED", { nonce: signed.claims.nonce, expiresAt: signed.claims.expiresAt, argsHash: signed.claims.argsHash }, request.id);
    return { token: signed.token, expiresAt: signed.claims.expiresAt, request };
  }

  deny(requestId: string) {
    const request = this.store.requests.get(requestId);
    if (!request || request.status !== "pending") throw new Error("Request is not pending approval");
    request.status = "denied";
    this.store.append("DENIED", { reason: "Denied by human operator" }, request.id);
    return request;
  }

  execute(token: string, args: Record<string, unknown>) {
    let claims;
    try { claims = verifyApproval(token); } catch (error) {
      this.store.append("TAMPER_DETECTED", { reason: (error as Error).message }); throw error;
    }
    const request = this.store.requests.get(claims.requestId);
    const session = request && this.store.sessions.get(request.sessionId);
    const fail = (reason: string) => { this.store.append("TAMPER_DETECTED", { reason, requestId: claims.requestId }, claims.requestId); throw new Error(reason); };
    if (!request || !session) return fail("Approval references an unknown request");
    if (session.status === "frozen") return fail("Session is frozen");
    if (request.status !== "approved") return fail("Request is not approved");
    if (this.store.usedNonces.has(claims.nonce)) return fail("Approval nonce has already been used");
    if (claims.toolName !== request.toolName || claims.argsHash !== argsHash(args) || claims.argsHash !== argsHash(request.args)) return fail("Execution arguments do not match the approved request");
    this.store.usedNonces.add(claims.nonce);
    request.status = "executed";
    if (request.toolName === "wallet.transfer") { const amount = Number(args.amount); session.spentSoFar += amount; this.store.walletBalance -= amount; }
    if (request.toolName === "email.send") session.emailTimestamps.push(Date.now());
    const result = { ok: true, toolName: request.toolName, executedAt: new Date().toISOString(), walletBalance: this.store.walletBalance };
    this.store.append("EXECUTED", { ...result, argsHash: claims.argsHash }, request.id);
    return result;
  }
}
