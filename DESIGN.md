---
name: ActionGate
description: A compact dark operator console for controlling and reviewing AI-agent actions.
colors:
  console-bg: "#070a0d"
  surface: "#0e1318"
  surface-raised: "#131a21"
  border: "#24303b"
  divider: "#1a242d"
  text: "#f4f7f9"
  text-muted: "#91a0ad"
  protection-mint: "#71e6a5"
  protection-mint-soft: "#10281d"
  danger-red: "#ff7474"
  danger-red-soft: "#301718"
  warning-amber: "#f5bd63"
  warning-amber-soft: "#2b2213"
typography:
  display:
    fontFamily: "Segoe UI Variable, Segoe UI, sans-serif"
    fontSize: "clamp(26px, 3vw, 38px)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Segoe UI Variable, Segoe UI, sans-serif"
    fontSize: "16px"
    fontWeight: 700
  body:
    fontFamily: "Segoe UI Variable, Segoe UI, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "ui-monospace, monospace"
    fontSize: "10px"
    fontWeight: 800
    lineHeight: 1.3
    letterSpacing: "0.13em"
rounded:
  control: "7px"
  compact: "9px"
  panel: "14px"
  pill: "99px"
spacing:
  xs: "5px"
  sm: "8px"
  md: "14px"
  lg: "22px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.protection-mint}"
    textColor: "{colors.console-bg}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "38px"
  button-default:
    backgroundColor: "{colors.surface-raised}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "38px"
  input:
    backgroundColor: "{colors.console-bg}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "0 11px"
    height: "38px"
  status-success:
    backgroundColor: "{colors.protection-mint-soft}"
    textColor: "{colors.protection-mint}"
    rounded: "{rounded.pill}"
    padding: "4px 8px"
  setup-panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.panel}"
    padding: "22px"
---

# Design System: ActionGate

## Overview

**Creative North Star: "The Security Control Room"**

ActionGate is an Operate-mode console: compact, dark, and precise enough for security work without becoming theatrical. Tonal layering and thin dividers organize dense control-plane information, while the mint protection accent marks verified, selected, or safe states. The interface should feel calm under pressure and make the next action legible before it makes anything decorative.

System feedback is literal. Connection, approval, risk, and readiness states pair color with an icon and a text label; unverified providers remain visibly unconfigured until a real test succeeds. Page copy stays direct and operational, never implying credentials, provider access, or compliance that the product has not verified.

**Key Characteristics:**

- Dark operator-console surfaces with restrained tonal separation.
- Mint reserved for protection, verified success, selection, and primary action.
- Compact controls, labels, and panels optimized for scanning.
- Semantic status badges that never rely on color alone.
- Responsive flows that collapse to one column while keeping navigation discoverable.

## Colors

The palette is near-black and blue-gray, with a cool mint signal color and tightly scoped red and amber semantics.

### Primary

- **Protection Mint** (`protection-mint`): Verified connections, safe outcomes, selected scopes, active navigation details, focus rings, and primary actions.
- **Protection Mint Soft** (`protection-mint-soft`): Quiet success and selection surfaces that keep mint legible without filling large regions with the accent.

### Secondary

- **Warning Amber** (`warning-amber`): Time-sensitive approvals, pending decisions, shadow-mode caution, and risk scoring.
- **Danger Red** (`danger-red`): Blocking, denied or invalid outcomes, destructive controls, and recoverable errors.

### Neutral

- **Console Black** (`console-bg`): The application canvas and deepest code or detail wells.
- **Operator Surface** (`surface`): The default panel and card layer.
- **Raised Surface** (`surface-raised`): Controls and elements that need a modest lift from their container.
- **Structural Border** (`border`): Interactive control outlines and stronger boundaries.
- **Quiet Divider** (`divider`): Panel separators and low-emphasis structure.
- **Primary Text** (`text`): Headings, values, and actionable labels.
- **Muted Text** (`text-muted`): Supporting explanations, metadata, and inactive navigation.

**The Signal, Not Decoration Rule.** Mint, amber, and red communicate state or action. Keep large surfaces neutral unless a short-lived decision state needs emphasis.

**The Truthful State Rule.** Never render an integration as connected merely because its setup card exists; use a neutral or needs-configuration treatment until verification succeeds.

## Typography

**Display Font:** Segoe UI Variable (with Segoe UI and sans-serif fallbacks)  
**Body Font:** Segoe UI Variable (with Segoe UI and sans-serif fallbacks)  
**Label/Mono Font:** UI monospace (with monospace fallback)

**Character:** The system font keeps operational text familiar and fast, while monospace is reserved for keys, arguments, scores, timestamps, code, and terse control labels. Tight headline tracking adds authority without introducing a separate display face.

### Hierarchy

- **Display** (700, responsive `display` token, 1.08): Page titles only.
- **Headline** (700, `headline` token): Section titles and modal decisions.
- **Body** (400, `body` token): Explanations and primary supporting copy, generally kept to readable line lengths.
- **Label** (800, `label` token, uppercase when used as a control-plane eyebrow): Navigation group labels, compact status language, and technical metadata.
- **Technical Detail** (UI monospace, typically 10–14px): Code snippets, exact arguments, countdown values, risk points, and timestamps.

**The Human First, Exact Second Rule.** Lead with a plain-language decision or consequence; place exact arguments and machine detail behind a clearly labeled disclosure when they would interrupt the main task.

## Layout

The desktop shell uses a sticky 68px top bar, a 232px navigation rail, and a centered content region capped at 1180px. Main content uses compact vertical rhythm and narrow gaps; setup and policy surfaces prefer bounded panels, two-column splits, and three-column card groups only when the viewport can preserve readable cards.

At 760px and below, the rail becomes a horizontally scrollable navigation row with an explicit “Swipe navigation for more” affordance. Page headers, setup splits, connector grids, channels, forms, and readiness grids collapse to a single column. At 600px and below, action groups and page-header actions stretch to the available width where that improves touch access.

**The One-Column Recovery Rule.** Dense desktop groupings must linearize into an obvious reading and action order on mobile; never preserve a cramped multi-column control plane just to match desktop composition.

## Elevation & Depth

The system is flat by default and uses tonal layering, borders, and sticky positioning for most depth. Shadows are rare and structural: a mint halo supports the protected pulse, deep black shadows lift dialogs and toasts above the console, and the active navigation item uses an inset mint rule rather than a floating shadow.

### Shadow Vocabulary

- **Protected Pulse** (`0 0 0 4px #13231a`): A quiet halo around the persistent protection indicator.
- **Approval Dialog** (`0 24px 80px #000`): Strong isolation for a time-sensitive modal decision.
- **Transient Toast** (`0 12px 40px #000`): Separation for brief system feedback.
- **Active Navigation Rule** (`inset 2px 0 var(--mint)`): Positional emphasis without raising the navigation item.

**The Flat-by-Default Rule.** Use a shadow only when an element crosses layers or demands immediate attention; use surface tone and borders for ordinary grouping.

## Shapes

Controls use gently curved corners, compact panels use the `compact` radius, and important setup panels use the larger `panel` radius. Statuses, chips, progress tracks, and switches use the pill radius. Circular geometry is reserved for pulses, readiness dots, radio indicators, and step numbers. Borders are thin and subdued until hover, focus, selection, warning, or danger increases their contrast.

**The Radius Follows Scale Rule.** Keep small controls tight, let major panels breathe, and reserve pills for short statuses or binary selections rather than generic containers.

## Components

### Buttons

- **Shape:** Compact, gently curved controls using the `control` radius and a 38px minimum height.
- **Primary:** Mint fill with near-black text; use for the single strongest next action in a region.
- **Default:** Raised neutral fill with a structural border; use for ordinary actions.
- **Danger:** Deep red fill, stronger red border, and white text for explicit stop or block actions.
- **Hover / Focus:** Increase border or fill contrast on hover. All interactive controls use the shared 2px mint focus-visible outline with a 2px offset.
- **Disabled:** Reduce opacity and remove the pointer cursor while preserving the label.

### Chips

- **Style:** Scope chips are small pill controls with subdued text and a quiet border.
- **State:** Selected scopes gain a soft mint surface, stronger green border, mint check icon, and `aria-pressed`; unselected scopes remain neutral. Selection is always visible without color alone.

### Cards / Containers

- **Corner Style:** Compact cards use the `compact` radius; setup sections use the `panel` radius.
- **Background:** Default panels use the operator surface; nested connector and code cards step down toward the console canvas.
- **Shadow Strategy:** Flat at rest; use borders and tonal contrast.
- **Border:** Quiet dividers for grouping and stronger semantic borders only for selected, verified, warning, or error states.
- **Internal Padding:** Setup sections use the `lg` spacing token; nested cards tighten to the `md` range.

### Inputs / Fields

- **Style:** Deep background, structural 1px border, `control` radius, 38px minimum height, and compact horizontal padding.
- **Focus:** Shared mint focus-visible outline with offset; do not depend on a border-color shift alone.
- **Error / Disabled:** Explain the recoverable problem in text. Disabled values remain readable and must not masquerade as editable controls.

### Statuses

- **Style:** Compact uppercase pill with a semantic icon, text label, border, and softly tinted background.
- **Semantics:** Success covers verified and ready states; danger covers blocked, denied, invalid, and error states; warning covers pending approvals and shadow mode; configuration covers setup that still needs credentials or verification; neutral covers unknown, untested, and not-connected states.
- **Copy:** Prefer literal labels such as “Connected,” “Not connected,” “Not tested,” “Needs configuration,” “Pending,” and “Blocked.”

### Navigation

- **Desktop:** Muted links sit in the sticky left rail. The active route receives primary text, a slightly raised neutral surface, and an inset mint rule.
- **Mobile:** Navigation becomes a horizontally scrollable row below the top bar. Keep labels on one line and retain the overflow affordance so hidden routes are discoverable.

### Approval Dialog

The approval dialog is the highest-attention component. It presents a plain-language decision title, amber risk score, live countdown, risk breakdown, reviewer reasons, and exact arguments behind disclosure. It traps focus, restores focus when closed, allows Escape to fail closed, and auto-denies when the countdown expires. Actions distinguish “Block,” “Always allow,” and the mint “Allow once” path; none may imply broader authorization than the resulting receipt grants.

### Setup Panels

Setup leads with one short, numbered path to the first successful outcome: choose the agent, create a scoped key, then verify the connection. Reveal generated integration code only after the key exists, when it is actionable. Group tool connections and team, alert, or rollout controls behind plainly labeled optional disclosures so they remain discoverable without competing with first-run completion. Connector and channel cards display their real status and unmet requirements; secrets are described as server-side configuration and are never presented as browser-visible values after creation.

**The Primary Path First Rule.** Keep prerequisites and the first verifiable outcome visible in sequence; defer independent or later-stage configuration behind optional disclosures rather than interleaving it with activation.

## Do's and Don'ts

### Do:

- **Do** pair every risk, connection, readiness, and approval color with an icon or text label.
- **Do** use mint sparingly for verified protection, selection, focus, and the strongest safe action.
- **Do** expose selected connector scopes as toggleable chips with an explicit pressed state.
- **Do** show risk contributors and a visible expiration countdown before an approval decision.
- **Do** collapse setup and control-plane groupings to a clear single-column flow on narrow screens.
- **Do** keep unverified providers and missing credentials in honest neutral or needs-configuration states.

### Don't:

- **Don't** claim an external provider, approval channel, or connector is live before a real verification succeeds.
- **Don't** use color as the sole carrier of status, selection, risk, or readiness.
- **Don't** turn exact arguments, keys, or secret material into decorative content; disclose technical detail only where the task requires it.
- **Don't** spread mint across large neutral regions or use red and amber for decoration.
- **Don't** hide mobile navigation overflow without a visible affordance.
- **Don't** invent customer, compliance, or provider-capability claims in setup or status copy.
