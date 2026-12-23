# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers and security teams connecting autonomous AI agents built with OpenAI, Claude, LangGraph, n8n, or custom tool-calling systems. Reviewers and administrators need to understand, approve, block, and audit risky actions without reading code.

## Product Purpose

ActionGate is a runtime security gateway between AI agents and real tools. It evaluates every requested tool call, enforces deterministic policies, requests human approval for risky actions, blocks unsafe actions, and records a tamper-evident history.

## Positioning

Agents never receive downstream tool credentials directly. ActionGate combines a plug-and-play MCP/API proxy, exact-argument one-time approvals, policy budgets, session controls, and a hash-chained audit ledger at the point of execution.

## Operating Context

Users connect agents, configure Gmail/Outlook, Slack/Teams, Stripe/Razorpay, Drive/Dropbox, databases, GitHub, and custom REST tools, then operate ActionGate from a web control plane. Teams use live approvals, notifications, shadow mode, policy simulation, workspaces, and audit exports before enforcing policies in production.

## Capabilities and Constraints

- Next.js web console, Express TypeScript API, Supabase Auth/Postgres/RLS/Realtime, and Vercel deployment.
- MCP and REST interception with ALLOW, BLOCK, or NEEDS_APPROVAL decisions.
- Required capabilities include setup wizard, scoped API keys, connector permissions, multi-channel approvals, policy templates, shadow mode, explainable risk, workspaces/RBAC, policy simulation, OAuth-oriented MCP security, rate limits, secret protection, observability, backups, compliance reports, and incident timelines.
- Provider OAuth credentials, paid infrastructure, SSO identity-provider metadata, and messaging-provider credentials must be supplied by the project owner before those external services can become live. The interface must never claim that an unconfigured provider is connected.

## Brand Commitments

The product name is ActionGate. Copy is direct, plain-language, and security-conscious. The current dark operator-console identity and mint protection accent remain the incumbent visual system.

## Evidence on Hand

The repository contains a working policy engine, signed one-time approval receipts, a demo sandbox, a Supabase schema, SDK examples, an MCP endpoint, security regression tests, and live Vercel deployments. No customer claims, compliance certifications, or third-party provider credentials are available and none may be fabricated.

## Product Principles

- Fail closed whenever authorization, persistence, or policy evaluation is unavailable.
- Explain every decision in language a reviewer can act on.
- Keep the common setup path short while preserving advanced controls through progressive disclosure.
- Bind every session, key, connector, and audit record to an authenticated workspace.
- Never describe an external integration as live until a real connection test succeeds.

## Accessibility & Inclusion

Primary workflows must be keyboard accessible, responsive, and understandable without relying on color alone. Risk, connection, and approval states require text labels and recoverable error messages.
