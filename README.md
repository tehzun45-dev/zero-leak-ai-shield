# Zero-Leak AI Shield

**The Reversible Privacy Layer for AI.**

Zero-Leak AI Shield is a privacy-first AI data protection platform experience centered on **reversible, context-preserving tokenisation** — protecting sensitive business information while preserving the context AI needs to do useful work.

> **Honesty & Status Notice:** This repository contains the static marketing website, the **dependency-free local privacy engine** (`privacy-engine.js` with automated Node.js unit tests), and an **interactive client-side demonstration** (including simulated AI responses and simulated Enterprise Control Plane previews). Packaged browser extensions (Chrome MV3 target; Firefox and Safari planned), backend SaaS integrations, Google Workspace deployment, Microsoft Entra integration, and MCP/IDE hook agents are clearly marked as **Planned Roadmap** capabilities until implemented and tested.

## What's Available Today (Tested)

- **`privacy-engine.js`** — Pure, local in-memory UMD engine (works identically in Browser & Node.js):
  - Detects: person names (context-aware), email addresses, phone numbers (US/international/India), financial amounts (`$`, `€`, `£`, `₹`, `USD`, etc.), invoice numbers, API keys/tokens, database credentials/URIs, client names, project codenames, and custom blocklist terms.
  - Context-preserving semantic tokenisation (`[PERSON_1]`, `[EMAIL_1]`, `[INVOICE_1]`, `[AMOUNT_1]`, `[DB_CRED_1]`, `[API_KEY_1]`, `[CLIENT_1]`, `[PROJECT_1]`, `[CUSTOM_1]`).
  - Re-scans sanitised prompts to confirm `unmaskedRemaining === 0`.
  - Single-pass deterministic restoration that safely flags **missing**, **duplicated**, **unknown**, and **modified/malformed** tokens without silently inserting wrong data.
  - **`prepareGmailSend()`** — Keeps AI chat history 100% masked even when sending an email directly from AI; restores original recipient, subject, and body **solely** into the local Gmail delivery payload and blocks sends if tokens are altered or unresolved.
  - **Unified Platform Engine** — `CLASSIFICATION_CATEGORIES` (8 categories), `createDefaultPolicy()`, `classifyDetections()`, `evaluatePolicy()` (`detect`, `warn`, `mask`, `block` across `prompt`, `code`, and `document` workflows), `createSecurityEvent()` (metadata-only, strips raw prompts/secrets), and `exportIncidentReport()` (JSON/CSV with formula-injection protection).
  - Ephemeral RAM vault (`clearVault`) and privacy-safe verification logs (`buildSafeVerificationLog` — zero original sensitive values exposed).
- **Automated Tests (`tests/privacy-engine.test.js`)** — 19 Node.js unit tests verifying detection, tokenisation, deterministic restoration, Gmail direct-send bridge, unified cross-workflow policy enforcement, privacy-safe event stripping, JSON/CSV incident report export, and edge cases.
- **Website, 3-Panel Demo & Unified 10-Section Security Console**:
  - Core positioning: *"One AI security platform. One detection engine. One policy system. One security console."* + *"The Reversible Privacy Layer for AI."*
  - **How Zero-Leak Works** — 4-step workflow with before-and-after Rahul / `INV-1025` / `$45,000` comparison
  - **3-Panel Interactive Demo + Connected Gmail Bridge** — *Panel 1: Original Prompt*, *Panel 2: What AI Receives*, *Panel 3: What the User Receives* (explicitly labeled *Simulated AI Response — Demonstration Only*), simulated Gmail Direct-Send Bridge (*keep AI masked, restore originals only in Gmail*), token mapping preview, custom blocklist, safe failure-state triggers (*Missing / Duplicated / Modified Token*), and **Step 5: Security Verification Bar**
  - **Built for Business** — 4 customer cards (*SaaS Companies*, *Software Development Agencies*, *IT Services Companies*, *Recruitment Businesses*)
  - **Unified 10-Section Enterprise Security Console (`console.js`)** — *Overview*, *Human AI Security* (includes preserved Client-Project Code Masking Studio), *AI Agent Security* (honest architecture & roadmap only — no fake live MCP discovery), *Data Protection*, *Investigation Centre* (metadata-only search/filter + JSON/CSV export + policy-change history), *AI Applications*, *Company Policies* (live shared policy system), *Users and Teams* (Admin vs Employee RBAC view switcher), *Integrations*, and *Settings*
  - **Pricing** — Solo `$9/month`, Team `$12/seat/month` (5-seat minimum), Enterprise Custom — with explicit **Available** vs. **Planned** tags

## Run Locally & Test

```bash
# Run automated unit tests (Node.js 20+)
node --test tests/privacy-engine.test.js

# Serve locally (recommended for Clipboard copy)
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser (or open `index.html` directly).

## Project Structure

```
zero-leak-ai-shield/
├── index.html                  # Website markup, 3-panel demo & console shell
├── styles.css                  # Responsive enterprise design system
├── privacy-engine.js           # Unified reversible privacy & policy engine (UMD)
├── app.js                      # 3-panel demo, Gmail bridge, pricing & FAQ logic
├── console.js                  # Unified 10-section enterprise security console
├── tests/
│   └── privacy-engine.test.js  # Automated unit test suite (19 node:test cases)
└── README.md
```
