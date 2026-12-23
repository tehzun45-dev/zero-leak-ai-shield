# Zero-Leak AI Shield

Modern B2B SaaS website and interactive product simulator for **Zero-Leak AI Shield** — a lightweight, 100% local browser extension for **Chrome, Firefox, and Safari** that activates automatically the moment you open ChatGPT, Claude, or Gemini (**no new app download required**) to detect and mask sensitive company data before it leaves your browser.

## Features

- **Hero & Navigation** — Enterprise dark navy (`#0f172a`) hero with electric blue (`#38bdf8`) accents, trust badges, responsive mobile drawer, and inline prompt-protection preview.
- **Interactive Live Product Simulator** — Mock ChatGPT / Claude / Gemini window with:
  - One-click sample leaks (*Client Invoice & Email*, *Source Code & API Key*, *Internal Project*)
  - Real-time 100% client-side detection (emails, phone numbers, invoice IDs, currency amounts, API keys, and custom blocklist terms)
  - Floating warning banner with **Mask Now**, **Undo**, and **Send & See Reply** actions
  - Side-by-side **Claude / AI Raw Reply (`0 Real Data`)** vs. **What You See on Screen (`Restored in RAM`)** comparison with **Copy Restored Draft** and **Show User View Only** toggle
  - Live **Leaks Prevented Today** counter and **Local Token Vault**
  - **Custom Company Blocklist** toggle with add/remove terms (default: `Project Apollo`)
- **How It Works** — 3-step rollout flow plus a 3-column **Claude Round-Trip** showcase.
- **Privacy Architecture** — On-device data flow boundary diagram and protection categories.
- **Enterprise Platform Suite (Interactive Preview)** — All 17 capabilities with category filters and a 5-tab Control Plane console:
  - **IDE Hooks, MCP & OTel** — Cursor, Claude Code & VS Code hooks (prompts, MCP tool calls, tool responses, shell), local `stdio` & remote `HTTP`/`SSE` MCP inventory, Shadow MCP risk scoring, and live OpenTelemetry audit trail.
  - **Client Code Masking (Dev Agents)** — Multi-client profile masking for developers using Claude Code, Cursor, or VS Code Copilot; swaps client names, internal URLs, DB URIs, S3 buckets, org packages, emails, AWS account IDs, and API keys for syntax-safe reversible tokens, shows the side-by-side restored patch, logs an OTel span, and lets you copy either version.
  - **12+ SaaS, Access & Email** — Data discovery/classification at rest across 12 SaaS apps, access misconfiguration revocation, and simulated AES-256-GCM email encryption.
  - **Lineage, Shadow AI & Investigation** — AI-based data lineage trace, Shadow AI blocking, autonomous AI investigation triage, and Claude Compliance API monitoring (conversations, files, projects, activity feed).
  - **Unified Policy Set** — One policy set across endpoint, browser, SaaS & agents with a safe **no-policy default** and live JSON export.
- **Pricing** — Monthly / Annual toggle across Solo, Team, and Enterprise with an interactive demo License Key checkout modal.
- **FAQ & Footer** — Accessible accordion and closing CTA footer.

## Run Locally

No build tools or package installs required.

### Option 1: Direct open
Open `index.html` directly in Chrome, Edge, Safari, or Firefox.

### Option 2: Local HTTP server (recommended for clipboard copy)
```bash
# Python 3
python3 -m http.server 8080

# or Node.js
npx serve .
```

Then open `http://localhost:8080`.

## Project Structure

```
zero-leak-ai-shield/
├── index.html   # Semantic 6-section markup & inline Lucide SVG icons
├── styles.css   # Responsive enterprise design system (Vanilla CSS)
├── app.js       # Client-side detector, masker, vault, round-trip reply & UI logic
└── README.md
```

> **Note:** All detection, masking, vault restoration, and checkout license key generation run strictly in the browser as an interactive demo — no data is sent to any server.
