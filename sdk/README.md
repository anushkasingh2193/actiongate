# ActionGate SDKs

Both clients fail closed: a timeout, network error, or non-2xx gateway response throws before the real tool can run.

```js
const gate = new ActionGate({ baseUrl: process.env.ACTIONGATE_URL });
const decision = await gate.intercept(session.id, "email.send", args);
```

```python
gate = ActionGate(base_url=os.environ["ACTIONGATE_URL"])
decision = gate.intercept(session["id"], "email.send", args)
```

Only execute the underlying Gmail, Slack, Stripe, filesystem, or wallet tool when `decision.decision == "ALLOW"`. For `NEEDS_APPROVAL`, wait for the one-use approval flow; for `BLOCK` or any client exception, stop.
