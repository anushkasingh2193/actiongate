import { describe, expect, it } from "vitest";
import { ControlPlane } from "./control-plane.js";
import { Gateway } from "./gateway.js";
import { evaluatePolicy } from "./policy.js";
import { Store } from "./store.js";

describe("enterprise control plane", () => {
  it("creates scoped keys, verifies them, and revokes them", () => {
    const plane = new ControlPlane();
    const created = plane.createApiKey("finance-agent", ["actions:intercept"], 30);
    expect(plane.verifyApiKey(created.secret, "actions:intercept")?.id).toBe(created.id);
    expect(plane.verifyApiKey(created.secret, "actions:execute")).toBeUndefined();
    plane.revokeApiKey(created.id);
    expect(plane.verifyApiKey(created.secret)).toBeUndefined();
  });

  it("does not report a connector as connected without credentials", () => {
    const plane = new ControlPlane();
    const gmail = plane.configureConnector("gmail", ["email.read"], false);
    expect(gmail.status).toBe("needs_configuration");
    expect(gmail.lastError).toContain("GOOGLE_CLIENT_ID");
  });
});

describe("explainable policy and shadow mode", () => {
  it("explains each risk contribution", () => {
    const state = new Store();
    const session = state.createSession();
    const result = evaluatePolicy("email.send", { to: "bad@xyz.com", attachment: "PAN.pdf" }, session, state.policy);
    expect(result.decision).toBe("BLOCK");
    expect(result.breakdown).toEqual(expect.arrayContaining([
      { label: "External recipient", points: 25 },
      { label: "Blocked or unknown domain", points: 20 },
      { label: "Sensitive attachment", points: 40 },
    ]));
  });

  it("records a would-block decision but allows execution in shadow mode", () => {
    const state = new Store(); state.shadowMode = true;
    const session = state.createSession();
    const request = new Gateway(state).intercept(session.id, "email.send", { to: "bad@xyz.com", attachment: "PAN.pdf" });
    expect(request.decision).toBe("ALLOW");
    expect(request.observedDecision).toBe("BLOCK");
    expect(request.reasons[0]).toContain("Shadow mode");
  });

  it("saved approval bypasses review but never bypasses hard blocks", () => {
    const state = new Store(); const gateway = new Gateway(state); const session = state.createSession();
    state.alwaysAllowedTools.add("wallet.transfer");
    expect(gateway.intercept(session.id, "wallet.transfer", { amount: 100, recipient: "Vendor" }).decision).toBe("ALLOW");
    expect(gateway.intercept(session.id, "wallet.transfer", { amount: 9999, recipient: "Vendor" }).decision).toBe("BLOCK");
  });

  it("fails closed when a pending approval reaches its deadline", () => {
    const state = new Store(); const gateway = new Gateway(state); const session = state.createSession();
    const request = gateway.intercept(session.id, "wallet.transfer", { amount: 100, recipient: "Vendor" });
    expect(request.expiresAt).toBeTruthy();
    request.expiresAt = new Date(Date.now() - 1).toISOString();
    expect(() => gateway.approve(request.id)).toThrow("automatically denied");
    expect(request.status).toBe("denied");
  });
});
