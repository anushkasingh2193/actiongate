import { Prisma, PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { Store } from "./store.js";

const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

class DatabaseMirror {
  private client?: PrismaClient;
  private userId?: string;
  private queue = Promise.resolve();

  get enabled() { return Boolean(process.env.DATABASE_URL); }

  async initialize(store: Store) {
    if (!this.enabled) return;
    this.client = new PrismaClient();
    const user = await this.client.user.upsert({
      where: { email: "demo@actiongate.local" },
      update: { name: "Demo Operator", role: "operator" },
      create: { name: "Demo Operator", email: "demo@actiongate.local", passwordHash: await bcrypt.hash("demo1234", 12), role: "operator" },
    });
    this.userId = user.id;
    await this.syncPolicy(store);
  }

  queueSync(store: Store) {
    if (!this.client || !this.userId) return;
    this.queue = this.queue.then(() => this.sync(store)).catch((error) => console.error("PostgreSQL mirror failed:", error));
  }

  private async syncPolicy(store: Store) {
    if (!this.client || !this.userId) return;
    const existing = await this.client.policy.findFirst({ where: { userId: this.userId } });
    const data = {
      maxSingleSpend: store.policy.maxSingleSpend, maxSessionSpend: store.policy.maxSessionSpend,
      maxEmailsPerMin: store.policy.maxEmailsPerMin, blockedDomains: json(store.policy.blockedDomains),
      sensitiveFiles: json(store.policy.sensitiveFiles), requireApprovalTools: json(store.policy.requireApprovalTools),
    };
    if (existing) await this.client.policy.update({ where: { id: existing.id }, data });
    else await this.client.policy.create({ data: { ...data, userId: this.userId } });
  }

  private async sync(store: Store) {
    if (!this.client || !this.userId) return;
    await this.syncPolicy(store);
    for (const session of store.sessions.values()) {
      await this.client.agentSession.upsert({
        where: { id: session.id },
        update: { status: session.status, spentSoFar: session.spentSoFar, actionCount: session.actionCount },
        create: { id: session.id, userId: this.userId, status: session.status, spentSoFar: session.spentSoFar, actionCount: session.actionCount, createdAt: new Date(session.createdAt) },
      });
    }
    for (const request of store.requests.values()) {
      await this.client.actionRequest.upsert({
        where: { id: request.id },
        update: { status: request.status, approvalNonce: request.approvalNonce, expiresAt: request.expiresAt ? new Date(request.expiresAt) : null },
        create: { id: request.id, sessionId: request.sessionId, toolName: request.toolName, argsJson: json(request.args), riskScore: request.riskScore, previewText: request.previewText, status: request.status, approvalNonce: request.approvalNonce, expiresAt: request.expiresAt ? new Date(request.expiresAt) : null },
      });
    }
    for (const entry of store.ledger) {
      await this.client.auditLedger.upsert({
        where: { id: entry.id }, update: {},
        create: { id: entry.id, actionRequestId: entry.actionRequestId, eventType: entry.eventType, payloadJson: json(entry.payload), prevHash: entry.prevHash, currentHash: entry.currentHash, createdAt: new Date(entry.createdAt) },
      });
    }
  }

  async resetRuntime() {
    if (!this.client || !this.userId) return;
    await this.client.auditLedger.deleteMany();
    await this.client.actionRequest.deleteMany({ where: { session: { userId: this.userId } } });
    await this.client.agentSession.deleteMany({ where: { userId: this.userId } });
  }
}

export const database = new DatabaseMirror();
