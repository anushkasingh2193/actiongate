from urllib import request
import json


class ActionGate:
    def __init__(self, base_url="https://actiongate-api.vercel.app", api_key=None):
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key

    def _post(self, path, payload):
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        try:
            req = request.Request(self.base_url + path, data=json.dumps(payload).encode(), headers=headers, method="POST")
            with request.urlopen(req, timeout=10) as response:
                return json.loads(response.read())
        except Exception as exc:
            raise RuntimeError(f"ActionGate unavailable; action blocked: {exc}") from exc

    def start_session(self, source="Python agent"):
        return self._post("/api/sessions", {"source": source})

    def intercept(self, session_id, tool_name, args):
        return self._post("/api/gate/intercept", {"sessionId": session_id, "toolName": tool_name, "args": args})
