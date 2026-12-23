# ActionGate enterprise deployment

ActionGate fails closed when API-key or request-signature enforcement is enabled. Provider connections remain unavailable until their server-side credentials exist; the UI never treats a client-side toggle as proof of a connection.

## Required production controls

- Set `ACTIONGATE_REQUIRE_API_KEY=true` and `ACTIONGATE_REQUIRE_SIGNATURE=true` at the API.
- Store the Ed25519 signing key in AWS KMS, Vault, or an HSM-backed secret environment. Never expose it through a `NEXT_PUBLIC_` variable.
- Configure Redis for distributed budget, velocity, nonce, and rate-limit counters.
- Configure `ACTIONGATE_OAUTH_ISSUER` for OAuth 2.1 protected-resource discovery and Supabase SSO for SAML workspaces.
- Set `ACTIONGATE_SIEM_WEBHOOK_URL` for event export and `ACTIONGATE_BACKUP_BUCKET` for immutable ledger snapshots.
- Add provider OAuth/API credentials only to the API runtime. Connector cards list the exact missing variables.

## Monitoring and recovery

`GET /metrics` exposes Prometheus counters. The compose stack includes Prometheus and Grafana. Back up PostgreSQL daily with object-lock retention and verify the hash-chain head after restore. Policy rollback creates a new version referencing `rollback_of`, preserving history.

## Deployment boundary

The repository includes the control plane, schema, permission scopes, observable connection state, and deployment hooks. AWS KMS, SAML providers, WhatsApp/Telegram applications, and SIEM destinations require credentials owned by the deploying organization before they can become live.
