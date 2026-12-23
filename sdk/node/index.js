export class ActionGate {
  constructor({ baseUrl, apiKey } = {}) {
    this.baseUrl = (baseUrl ?? "https://actiongate-api.vercel.app").replace(/\/$/, "");
    this.apiKey = apiKey;
  }

  async request(path, body) {
    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}) },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(`ActionGate returned ${response.status}`);
      return await response.json();
    } catch (error) {
      throw new Error(`ActionGate unavailable; action blocked: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  startSession(source = "Node agent") { return this.request("/api/sessions", { source }); }
  intercept(sessionId, toolName, args) { return this.request("/api/gate/intercept", { sessionId, toolName, args }); }
}
