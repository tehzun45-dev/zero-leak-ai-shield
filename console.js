/* ==========================================================================
   Zero-Leak AI Shield — Unified 10-Section Enterprise Security Console
   One AI security platform. One detection engine. One policy system.
   One security console.
   - 100% local in-memory execution via window.ZeroLeakPrivacyEngine.
   - Zero network calls, zero localStorage/cookie persistence of secrets.
   - Privacy-safe metadata only inside Investigation Centre.
   - Honest separation of implemented local engine vs. planned roadmap items.
   - Strict Admin vs. Employee role view separation.
   ========================================================================== */
(function () {
  "use strict";

  const root = document.getElementById("zlUnifiedConsole");
  const Engine = window.ZeroLeakPrivacyEngine;
  if (!root || !Engine) return;

  /* ------------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------------ */
  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatTime(iso) {
    try {
      const d = new Date(iso);
      return d.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (_e) {
      return String(iso || "");
    }
  }

  function notify(msg) {
    const toastEl = document.getElementById("simToast");
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(notify._t);
    notify._t = setTimeout(() => toastEl.classList.remove("show"), 2900);
  }

  function downloadText(filename, content, mime) {
    try {
      const blob = new Blob([content], { type: mime || "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch (_e) {
      return false;
    }
  }

  /* ------------------------------------------------------------------------
     Shared Console State (RAM Only — Zero Sensitive Retention)
     ------------------------------------------------------------------------ */
  const NAV_ITEMS = [
    { id: "overview", label: "Overview", group: "Platform", adminOnly: false },
    { id: "human-ai", label: "Human AI Security", group: "Security Pillars", adminOnly: false },
    { id: "agent-security", label: "AI Agent Security", group: "Security Pillars", adminOnly: false },
    { id: "data-protection", label: "Data Protection", group: "Security Pillars", adminOnly: false },
    { id: "investigation", label: "Investigation Centre", group: "Security Pillars", adminOnly: true },
    { id: "applications", label: "AI Applications", group: "Governance", adminOnly: false },
    { id: "policies", label: "Company Policies", group: "Governance", adminOnly: true },
    { id: "users-teams", label: "Users and Teams", group: "Governance", adminOnly: true },
    { id: "integrations", label: "Integrations", group: "Administration", adminOnly: true },
    { id: "settings", label: "Settings", group: "Administration", adminOnly: true },
  ];

  const NAV_ICONS = {
    overview: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    "human-ai": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 11a4 4 0 0 1-4 4"/>',
    "agent-security": '<rect width="18" height="12" x="3" y="8" rx="2"/><path d="M12 2v6"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/>',
    "data-protection": '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
    investigation: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    applications: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
    policies: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="m9 15 2 2 4-4"/>',
    "users-teams": '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    integrations: '<path d="M12 22v-5"/><path d="M9 8V2"/><path d="M15 8V2"/><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  };

  function iconSvg(id, size) {
    const s = size || 16;
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${NAV_ICONS[id] || NAV_ICONS.overview}</svg>`;
  }

  function makeSeededEvents() {
    const now = Date.now();
    const h = 3600 * 1000;
    const d = 24 * h;
    return [
      Engine.createSecurityEvent({
        id: "EVT-SAMPLE-1041",
        timestamp: new Date(now - 2 * h).toISOString(),
        workflow: "prompt",
        app: "ChatGPT",
        actorRole: "employee",
        team: "Sales & Success",
        categories: ["PII", "Financial"],
        findingCount: 4,
        maskedCount: 4,
        action: "mask",
        riskScore: 68,
        policyVersion: "v1.0",
        status: "protected",
        source: "sample",
        note: "Sample metadata — originals masked locally before prompt left device.",
      }),
      Engine.createSecurityEvent({
        id: "EVT-SAMPLE-1039",
        timestamp: new Date(now - 7 * h).toISOString(),
        workflow: "code",
        app: "Claude Code",
        actorRole: "employee",
        team: "Engineering",
        categories: ["API Keys", "Code Secrets"],
        findingCount: 3,
        maskedCount: 3,
        action: "mask",
        riskScore: 95,
        policyVersion: "v1.0",
        status: "protected",
        source: "sample",
        note: "Sample metadata — syntax-safe reversible tokens applied to source snippet.",
      }),
      Engine.createSecurityEvent({
        id: "EVT-SAMPLE-1035",
        timestamp: new Date(now - 1 * d - 3 * h).toISOString(),
        workflow: "document",
        app: "Claude",
        actorRole: "employee",
        team: "HR & Recruitment",
        categories: ["PII", "Employee Data"],
        findingCount: 5,
        maskedCount: 4,
        action: "warn",
        riskScore: 56,
        policyVersion: "v1.0",
        status: "flagged",
        source: "sample",
        note: "Sample metadata — coaching banner shown for candidate record review.",
      }),
      Engine.createSecurityEvent({
        id: "EVT-SAMPLE-1030",
        timestamp: new Date(now - 2 * d - 5 * h).toISOString(),
        workflow: "gmail_bridge",
        app: "Gmail Bridge (Sim)",
        actorRole: "employee",
        team: "Finance & Legal",
        categories: ["PII", "Financial"],
        findingCount: 4,
        maskedCount: 4,
        action: "gmail_sent_masked",
        riskScore: 68,
        policyVersion: "v1.0",
        status: "protected",
        source: "sample",
        note: "Sample metadata — AI thread stayed masked; restored only inside Gmail.",
      }),
      Engine.createSecurityEvent({
        id: "EVT-SAMPLE-1024",
        timestamp: new Date(now - 3 * d - 4 * h).toISOString(),
        workflow: "code",
        app: "Cursor",
        actorRole: "employee",
        team: "Engineering",
        categories: ["API Keys", "Customer Data"],
        findingCount: 2,
        maskedCount: 0,
        action: "block",
        riskScore: 84,
        policyVersion: "v1.0",
        status: "blocked",
        source: "sample",
        note: "Sample metadata — upload held by strict API credential policy.",
      }),
      Engine.createSecurityEvent({
        id: "EVT-SAMPLE-1018",
        timestamp: new Date(now - 5 * d - 2 * h).toISOString(),
        workflow: "prompt",
        app: "Gemini",
        actorRole: "employee",
        team: "Sales & Success",
        categories: ["Confidential"],
        findingCount: 1,
        maskedCount: 1,
        action: "mask",
        riskScore: 34,
        policyVersion: "v1.0",
        status: "protected",
        source: "sample",
        note: "Sample metadata — internal project codename replaced locally.",
      }),
    ];
  }

  const CODE_PROFILES = {
    acme: {
      name: "AcmeCorp — Project Apollo",
      aliases: ["AcmeCorp", "Project Apollo", "acme_prod_99"],
      samples: {
        api: {
          file: "billing-service.ts",
          code: `// AcmeCorp — Project Apollo billing client\nimport { createClient } from "@acmecorp/billing-sdk";\n\nconst DB_URL = "postgres://svc_billing:S3cr3tPass!@prod-db.acmecorp.internal:5432/apollo_prod";\nconst ARCHIVE_BUCKET = "s3://acmecorp-client-invoices";\n\nexport const billing = createClient({\n  apiKey: "sk-proj-98a7f6d5s4a3f2g1h0j9k8l7",\n  tenantId: "acme_prod_99",\n  bucket: ARCHIVE_BUCKET,\n});`,
        },
        sdk: {
          file: "webhook_handler.py",
          code: `# Client: AcmeCorp (Project Apollo) webhook handler\nWEBHOOK_OWNER = "priya.sharma@acmecorp.com"\nPROD_KEY = "sk-proj-44m9k2p8q1w7e5r3t6y0u2i4"\nTENANT = "acme_prod_99"\n\ndef verify_event(headers: dict) -> bool:\n    return headers.get("X-Client-Org") == "AcmeCorp"`,
        },
        env: {
          file: ".env.production",
          code: `# AcmeCorp Project Apollo production environment\nDATABASE_URL=postgres://apollo_admin:T0pS3cr3t@db.acmecorp.internal:5432/apollo_prod\nS3_BACKUP_BUCKET=s3://acmecorp-apollo-backups\nCLIENT_SUPPORT_EMAIL=ops@acmecorp.com\nOPENAI_API_KEY=sk-proj-98a7f6d5s4a3f2g1h0j9k8l7`,
        },
      },
    },
    finbank: {
      name: "FinBank — Core Ledger",
      aliases: ["FinBank", "Core Ledger", "finbank_eu_01"],
      samples: {
        api: {
          file: "ledger-sync.ts",
          code: `// FinBank — Core Ledger reconciliation service\nimport { LedgerClient } from "@finbank/core-sdk";\n\nconst DB_URL = "postgres://ledger_rw:VaultKey99@eu-db.finbank.internal:5432/core_ledger";\nconst EXPORT_BUCKET = "s3://finbank-eu-settlements";\n\nexport const client = new LedgerClient({\n  apiKey: "sk-proj-71z8x9c0v2b4n6m8q1w3e5r7",\n  tenantId: "finbank_eu_01",\n  bucket: EXPORT_BUCKET,\n});`,
        },
        sdk: {
          file: "settlement_worker.py",
          code: `# Client: FinBank (Core Ledger)\nCOMPLIANCE_CONTACT = "audit@finbank.io"\nAPI_SECRET = "sk-proj-33a4s5d6f7g8h9j0k1l2z3x4"\nTENANT = "finbank_eu_01"\n\ndef push_report():\n    return {"org": "FinBank", "tenant": TENANT}`,
        },
        env: {
          file: ".env.eu-prod",
          code: `# FinBank Core Ledger EU production config\nDATABASE_URL=postgres://fin_app:EuPass2026!@db.finbank.internal:5432/core_ledger\nS3_AUDIT_BUCKET=s3://finbank-ledger-audit-logs\nALERT_EMAIL=secops@finbank.io`,
        },
      },
    },
  };

  const DOC_SAMPLES = {
    prompt: "Send an email to Rahul at rahul@company.com about invoice INV-1025 worth $45,000 for AcmeCorp.",
    code: 'const cfg = { db: "postgres://admin:S3cr3t!@db.acme.internal:5432/prod", key: "sk-proj-98a7f6d5s4a3f2g1h0j9k8l7", org: "@acmecorp/sdk" };',
    document: "Confidential Board Memo — Project Apollo\nClient: AcmeCorp | Primary Contact: Priya Sharma (priya.sharma@acmecorp.com, +1-415-555-0192)\nQ4 Contract Value: $128,500 | Reference: INV-8842",
  };

  const state = {
    activeNav: "overview",
    roleMode: "admin", // "admin" | "employee"
    sidebarOpenMobile: false,
    policyVersionNum: 0,
    policy: Engine.createDefaultPolicy("v1.0"),
    policyHistory: [
      {
        version: "v1.0",
        timestamp: new Date(Date.now() - 6 * 24 * 3600 * 1000).toISOString(),
        actor: "admin@yourcompany.com",
        summary: "Initial unified baseline policy created (reversible masking default).",
      },
    ],
    events: makeSeededEvents(),
    filters: {
      search: "",
      date: "all",
      category: "all",
      risk: "all",
      source: "all",
    },
    humanControls: {
      promptScan: true,
      clipboardGuard: true,
      fileUploadCheck: true,
      codeProtection: true,
      coachingBanners: true,
    },
    dpWorkflow: "document",
    dpInput: DOC_SAMPLES.document,
    dpResult: null,
    codeProfile: "acme",
    codeSample: "api",
    codeAgent: "Claude Code",
    codeAliases: [...CODE_PROFILES.acme.aliases],
    codeInput: CODE_PROFILES.acme.samples.api.code,
    codeEval: null,
    codeRestored: null,
    appsSearch: "",
    apps: [
      { id: "chatgpt", name: "ChatGPT (OpenAI)", group: "Web AI Assistant", status: "Chrome MV3 Target", tone: "local", monitored: true, coverage: "Prompt + Paste + Gmail Bridge" },
      { id: "claude", name: "Claude (Anthropic)", group: "Web AI Assistant", status: "Chrome MV3 Target", tone: "local", monitored: true, coverage: "Prompt + Paste + Gmail Bridge" },
      { id: "gemini", name: "Gemini (Google)", group: "Web AI Assistant", status: "Chrome MV3 Target", tone: "local", monitored: true, coverage: "Prompt + Paste" },
      { id: "cursor", name: "Cursor IDE", group: "AI Coding Assistant", status: "Code Mask Preview", tone: "beta", monitored: true, coverage: "Syntax-Safe Token Preview" },
      { id: "claude-code", name: "Claude Code", group: "AI Coding Assistant", status: "Code Mask Preview", tone: "beta", monitored: true, coverage: "Syntax-Safe Token Preview" },
      { id: "copilot", name: "VS Code Copilot", group: "AI Coding Assistant", status: "Planned Integration", tone: "planned", monitored: true, coverage: "Planned Hook Policy Gate" },
      { id: "perplexity", name: "Perplexity AI", group: "Web AI Assistant", status: "Planned Extension", tone: "planned", monitored: false, coverage: "Browser Target (Roadmap)" },
      { id: "gmail", name: "Gmail Direct-Send Bridge", group: "Business Application", status: "Simulated Demo", tone: "beta", monitored: true, coverage: "Keep AI Masked · Restore in Gmail" },
    ],
    settings: {
      autoClearVaultMinutes: 15,
      notifyOnBlock: true,
      showInlineCoaching: true,
    },
  };

  /* ------------------------------------------------------------------------
     Cross-Module Bridge (Lets #simulator emit metadata events & read policy)
     ------------------------------------------------------------------------ */
  function bumpPolicyVersion(summary) {
    state.policyVersionNum += 1;
    state.policy.version = `v1.${state.policyVersionNum}`;
    state.policy.updatedAt = new Date().toISOString();
    state.policy.updatedBy = "admin@yourcompany.com";
    state.policyHistory.unshift({
      version: state.policy.version,
      timestamp: state.policy.updatedAt,
      actor: state.policy.updatedBy,
      summary,
    });
    window.dispatchEvent(
      new CustomEvent("zlas:policy-updated", { detail: { policy: state.policy } })
    );
  }

  function recordEvent(meta) {
    const ev = Engine.createSecurityEvent({
      ...meta,
      policyVersion: state.policy.version,
      source: meta.source || "local_session",
    });
    state.events.unshift(ev);
    if (state.events.length > 200) state.events.length = 200;
    if (state.activeNav === "overview" || state.activeNav === "investigation") {
      renderMainContent();
    }
    return ev;
  }

  window.ZeroLeakConsole = {
    getPolicy: () => state.policy,
    getRoleMode: () => state.roleMode,
    recordEvent,
    openSection: (navId) => {
      state.activeNav = navId;
      renderAll();
      root.scrollIntoView({ behavior: "smooth", block: "start" });
    },
  };

  /* ------------------------------------------------------------------------
     Render Chrome (Sidebar + Topbar + Content)
     ------------------------------------------------------------------------ */
  function renderSidebar() {
    const navGroups = ["Platform", "Security Pillars", "Governance", "Administration"];
    let html = `
      <div class="zlc-side-brand">
        <span class="zlc-side-logo" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>
            <path d="m9 12 2 2 4-4"/>
          </svg>
        </span>
        <div>
          <div class="zlc-side-title">Zero-Leak Console</div>
          <div class="zlc-side-sub">Policy ${esc(state.policy.version)} · Local RAM</div>
        </div>
      </div>
      <nav class="zlc-nav" aria-label="Enterprise console navigation">
    `;

    for (const group of navGroups) {
      const items = NAV_ITEMS.filter((i) => i.group === group);
      html += `<div class="zlc-nav-group-label">${esc(group)}</div>`;
      for (const item of items) {
        const locked = state.roleMode === "employee" && item.adminOnly;
        const active = state.activeNav === item.id;
        html += `
          <button type="button" class="zlc-nav-item ${active ? "active" : ""} ${locked ? "is-locked" : ""}" data-zlc-nav="${item.id}" aria-current="${active ? "page" : "false"}">
            ${iconSvg(item.id, 15)}
            <span class="zlc-nav-label">${esc(item.label)}</span>
            ${locked ? '<span class="zlc-lock-badge" title="Admin access required">Admin</span>' : ""}
          </button>
        `;
      }
    }

    html += `
      </nav>
      <div class="zlc-side-foot">
        <div class="zlc-privacy-dot-row">
          <span class="zlc-live-dot"></span>
          <span>Zero raw prompt storage</span>
        </div>
        <div class="zlc-side-foot-note">Interactive preview using local engine + labeled sample metadata.</div>
      </div>
    `;
    return html;
  }

  function renderTopbar() {
    const activeMeta = NAV_ITEMS.find((i) => i.id === state.activeNav) || NAV_ITEMS[0];
    return `
      <div class="zlc-topbar-left">
        <button type="button" class="zlc-mobile-nav-btn" id="zlcMobileNavBtn" aria-label="Toggle console menu">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
        </button>
        <div>
          <div class="zlc-topbar-title">${esc(activeMeta.label)}</div>
          <div class="zlc-topbar-sub">Unified Engine · Policy ${esc(state.policy.version)} · Local Browser Processing</div>
        </div>
      </div>
      <div class="zlc-topbar-right">
        <div class="zlc-role-switch" role="group" aria-label="Console access role preview">
          <button type="button" class="zlc-role-btn ${state.roleMode === "admin" ? "active" : ""}" data-zlc-role="admin">Admin View</button>
          <button type="button" class="zlc-role-btn ${state.roleMode === "employee" ? "active" : ""}" data-zlc-role="employee">Employee View</button>
        </div>
      </div>
    `;
  }

  function renderRestrictedView(item) {
    return `
      <div class="zlc-restricted-card">
        <div class="zlc-restricted-icon">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        </div>
        <h3>Administrator Access Required</h3>
        <p><strong>${esc(item.label)}</strong> is restricted in <strong>Employee View</strong>. Zero-Leak separates employee productivity tools from company-wide policy enforcement, investigation logs, and RBAC settings.</p>
        <div class="zlc-btn-row" style="justify-content:center;margin-top:14px;">
          <button type="button" class="btn btn-primary btn-sm" id="zlcSwitchToAdminBtn">Switch to Admin View</button>
          <button type="button" class="btn btn-outline btn-sm" data-zlc-jump="human-ai">Open Human AI Security</button>
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 1: Overview
     ------------------------------------------------------------------------ */
  function buildActivityChartSvg() {
    const days = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(now.getTime() - i * 86400000);
      const key = dt.toISOString().slice(0, 10);
      const label = dt.toLocaleDateString(undefined, { weekday: "short" });
      days.push({ key, label, mask: 0, warn: 0, block: 0 });
    }
    for (const ev of state.events) {
      const k = String(ev.timestamp).slice(0, 10);
      const slot = days.find((d) => d.key === k);
      if (!slot) continue;
      if (ev.action === "block" || ev.action === "gmail_blocked") slot.block += 1;
      else if (ev.action === "warn" || ev.action === "restore_failed") slot.warn += 1;
      else slot.mask += 1;
    }
    const maxVal = Math.max(3, ...days.map((d) => d.mask + d.warn + d.block));
    const W = 520;
    const H = 175;
    const padL = 28;
    const padB = 28;
    const chartH = H - padB - 18;
    const step = (W - padL - 12) / days.length;

    let bars = "";
    days.forEach((d, idx) => {
      const x = padL + idx * step + step * 0.22;
      const bw = Math.min(34, step * 0.56);
      let y = 18 + chartH;
      const drawSeg = (count, fill) => {
        if (!count) return;
        const sh = Math.max(4, (count / maxVal) * chartH);
        y -= sh;
        bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${sh.toFixed(1)}" rx="3" fill="${fill}" />`;
      };
      drawSeg(d.mask, "#0ea5e9");
      drawSeg(d.warn, "#d97706");
      drawSeg(d.block, "#dc2626");
      bars += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#64748b" font-size="11">${esc(d.label)}</text>`;
    });

    const gridLines = [0, 0.5, 1]
      .map((ratio) => {
        const y = 18 + chartH - ratio * chartH;
        const v = Math.round(maxVal * ratio);
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - 8}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="3 3"/><text x="4" y="${(y + 4).toFixed(1)}" fill="#94a3b8" font-size="10">${v}</text>`;
      })
      .join("");

    return `<svg viewBox="0 0 ${W} ${H}" class="zlc-svg-chart" role="img" aria-label="7-day security event activity chart">${gridLines}${bars}</svg>`;
  }

  function renderOverview() {
    const totalEvents = state.events.length;
    const localSessionCount = state.events.filter((e) => e.source === "local_session").length;
    const maskedTotal = state.events.reduce((s, e) => s + e.maskedCount, 0);
    const blockedCount = state.events.filter((e) => e.action === "block" || e.action === "gmail_blocked").length;
    const activePolicies = Object.values(state.policy.categories).filter((c) => c.enabled).length;

    const riskCounts = { critical: 0, high: 0, medium: 0, low: 0 };
    state.events.forEach((e) => {
      riskCounts[e.riskLevel] = (riskCounts[e.riskLevel] || 0) + 1;
    });
    const denom = Math.max(1, totalEvents);

    const recent = state.events.slice(0, 5);

    return `
      <div class="zlc-banner-core">
        <div>
          <span class="zlc-eyebrow-pill">Unified Platform Preview</span>
          <h3>One AI security platform. One detection engine. One policy system. One security console.</h3>
          <p>Zero-Leak protects sensitive data through reversible, context-preserving tokenisation — restoring original values strictly inside your local browser or connected Gmail.</p>
        </div>
        <div class="zlc-btn-row">
          <button type="button" class="btn btn-primary btn-sm" data-zlc-jump="data-protection">Test Shared Engine</button>
          <button type="button" class="btn btn-secondary-dark btn-sm" data-zlc-jump="policies" ${state.roleMode === "employee" ? "disabled" : ""}>Manage Policies</button>
        </div>
      </div>

      <div class="zlc-kpi-grid">
        <div class="zlc-kpi-card">
          <span>Recorded Events</span>
          <strong>${totalEvents}</strong>
          <small>${localSessionCount} live session · ${totalEvents - localSessionCount} sample</small>
        </div>
        <div class="zlc-kpi-card">
          <span>Fields Masked Locally</span>
          <strong>${maskedTotal}</strong>
          <small>Reversible tokens (RAM only)</small>
        </div>
        <div class="zlc-kpi-card">
          <span>Policy Blocks / Holds</span>
          <strong class="${blockedCount > 0 ? "text-danger" : ""}">${blockedCount}</strong>
          <small>Zero secrets leaked in block</small>
        </div>
        <div class="zlc-kpi-card">
          <span>Active Categories</span>
          <strong>${activePolicies} / ${Engine.CLASSIFICATION_CATEGORIES.length}</strong>
          <small>Shared Policy ${esc(state.policy.version)}</small>
        </div>
      </div>

      <div class="zlc-pillar-grid">
        <article class="zlc-pillar-card">
          <div class="zlc-pillar-head"><span class="zlc-tag local">Pillar A · Active Preview</span></div>
          <h4>Human AI Security</h4>
          <p>Prompt scanning, clipboard &amp; upload controls, client-project code masking, and employee coaching.</p>
          <button type="button" class="zlc-link-btn" data-zlc-jump="human-ai">Open Human AI Security →</button>
        </article>
        <article class="zlc-pillar-card">
          <div class="zlc-pillar-head"><span class="zlc-tag planned">Pillar B · Architecture Roadmap</span></div>
          <h4>AI Agent Security</h4>
          <p>Extensible MCP discovery, agent inventory, and tool-access policy design (not yet live-enforced).</p>
          <button type="button" class="zlc-link-btn" data-zlc-jump="agent-security">View Architecture →</button>
        </article>
        <article class="zlc-pillar-card">
          <div class="zlc-pillar-head"><span class="zlc-tag local">Pillar C · Shared Engine</span></div>
          <h4>Data Protection &amp; Classification</h4>
          <p>8 unified categories with configurable Detect, Warn, Mask, or Block rules across prompts, code, and docs.</p>
          <button type="button" class="zlc-link-btn" data-zlc-jump="data-protection">Open Engine Tester →</button>
        </article>
        <article class="zlc-pillar-card">
          <div class="zlc-pillar-head"><span class="zlc-tag ${state.roleMode === "admin" ? "beta" : "muted"}">Pillar D · Admin Metadata</span></div>
          <h4>Investigation &amp; Intelligence</h4>
          <p>Privacy-safe event search, risk filtering, policy history, and JSON/CSV export — zero raw secrets stored.</p>
          <button type="button" class="zlc-link-btn" data-zlc-jump="investigation">${state.roleMode === "admin" ? "Open Investigation Centre →" : "Admin Access Only →"}</button>
        </article>
      </div>

      <div class="zlc-two-col">
        <div class="zlc-panel-card">
          <div class="zlc-panel-head">
            <div>
              <h4>Security Activity (Last 7 Days)</h4>
              <p>Aggregated metadata counts across all workflows</p>
            </div>
            <div class="zlc-legend">
              <span><i style="background:#0ea5e9"></i>Masked</span>
              <span><i style="background:#d97706"></i>Warn</span>
              <span><i style="background:#dc2626"></i>Blocked</span>
            </div>
          </div>
          ${buildActivityChartSvg()}
        </div>

        <div class="zlc-panel-card">
          <div class="zlc-panel-head">
            <div>
              <h4>Risk Distribution</h4>
              <p>Scored locally by category severity (0–100)</p>
            </div>
          </div>
          <div class="zlc-risk-bars">
            ${["critical", "high", "medium", "low"]
              .map((lvl) => {
                const c = riskCounts[lvl] || 0;
                const pct = Math.round((c / denom) * 100);
                return `
                  <div class="zlc-risk-row">
                    <div class="zlc-risk-row-head">
                      <span class="zlc-risk-pill ${lvl}">${lvl}</span>
                      <span>${c} events (${pct}%)</span>
                    </div>
                    <div class="zlc-meter"><span class="zlc-meter-fill ${lvl}" style="width:${pct}%"></span></div>
                  </div>
                `;
              })
              .join("")}
          </div>
        </div>
      </div>

      <div class="zlc-panel-card">
        <div class="zlc-panel-head">
          <div>
            <h4>Recent Privacy-Safe Events</h4>
            <p>Original sensitive text is never recorded — metadata &amp; event IDs only</p>
          </div>
          ${state.roleMode === "admin" ? '<button type="button" class="btn btn-outline btn-sm" data-zlc-jump="investigation">View All Events</button>' : ""}
        </div>
        <div class="zlc-table-wrap">
          <table class="zlc-table">
            <thead>
              <tr><th>Event ID</th><th>Workflow</th><th>App</th><th>Categories</th><th>Action</th><th>Risk</th><th>Source</th></tr>
            </thead>
            <tbody>
              ${recent
                .map(
                  (e) => `
                <tr>
                  <td class="mono">${esc(e.id)}</td>
                  <td>${esc(e.workflow)}</td>
                  <td>${esc(e.app)}</td>
                  <td>${e.categories.map((c) => `<span class="zlc-mini-chip">${esc(c)}</span>`).join(" ") || "—"}</td>
                  <td><span class="zlc-action-pill ${esc(e.action)}">${esc(e.action.replace(/_/g, " "))}</span></td>
                  <td><span class="zlc-risk-pill ${esc(e.riskLevel)}">${esc(e.riskLevel)}</span></td>
                  <td><span class="zlc-source-pill ${esc(e.source)}">${e.source === "local_session" ? "Live Session" : "Sample"}</span></td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 2: Human AI Security (Pillar A + Preserved Code Masking Studio)
     ------------------------------------------------------------------------ */
  function renderHumanAi() {
    const controls = [
      { key: "promptScan", title: "Prompt-Level Detection & Redaction", desc: "Real-time local scanning inside ChatGPT, Claude, and Gemini composers." },
      { key: "clipboardGuard", title: "Clipboard Paste Protection", desc: "Intercepts copied PII, keys, or invoices before pasting into AI inputs." },
      { key: "fileUploadCheck", title: "Document & File-Upload Pre-Check", desc: "Flags sensitive content in text/doc workflows before upload (preview below)." },
      { key: "codeProtection", title: "Developer Source Code Masking", desc: "Syntax-safe masking of client names, DB URIs, buckets, and API keys for AI coding agents." },
      { key: "coachingBanners", title: "User Security Coaching", desc: "Shows plain-language guidance instead of cryptic DLP errors." },
    ];

    const ev = state.codeEval;
    const codeVaultRows = ev && ev.vault && ev.vault.tokenToOriginal.size > 0
      ? [...ev.vault.tokenToOriginal.entries()]
          .map(([tok, orig]) => `<div class="vault-row"><span class="vault-token">${esc(tok)}</span><span class="vault-arrow">↔</span><span class="vault-original">${esc(orig)}</span></div>`)
          .join("")
      : '<div class="vault-empty">Click <strong>Evaluate &amp; Mask Code</strong> to inspect the reversible RAM token vault.</div>';

    return `
      <div class="zlc-section-intro">
        <div>
          <h3>Human AI Security — Employee Protection Module</h3>
          <p>Protect employees using AI browsers, documents, and coding assistants without slowing work down. Powered by the shared Zero-Leak policy engine (<strong>${esc(state.policy.version)}</strong>).</p>
        </div>
        <span class="zlc-tag local">Pillar A · Interactive Preview</span>
      </div>

      <div class="zlc-two-col">
        <div class="zlc-panel-card">
          <div class="zlc-panel-head">
            <div><h4>Employee Protection Layers</h4><p>Local preview toggles for workspace protection controls</p></div>
          </div>
          <div class="zlc-toggle-list">
            ${controls
              .map(
                (c) => `
              <div class="zlc-toggle-row">
                <div>
                  <strong>${esc(c.title)}</strong>
                  <span>${esc(c.desc)}</span>
                </div>
                <label class="switch" aria-label="${esc(c.title)}">
                  <input type="checkbox" data-zlc-human-toggle="${c.key}" ${state.humanControls[c.key] ? "checked" : ""} />
                  <span class="switch-slider"></span>
                </label>
              </div>`
              )
              .join("")}
          </div>
        </div>

        <div class="zlc-panel-card">
          <div class="zlc-panel-head">
            <div><h4>AI Application Status &amp; Coaching</h4><p>User-friendly risk nudges replace static blocking</p></div>
          </div>
          <div class="zlc-status-grid">
            ${state.apps.slice(0, 4).map((a) => `
              <div class="zlc-mini-app-card">
                <div class="zlc-mini-app-top">
                  <strong>${esc(a.name)}</strong>
                  <span class="zlc-tag ${esc(a.tone)}">${esc(a.status)}</span>
                </div>
                <small>${esc(a.coverage)}</small>
              </div>
            `).join("")}
          </div>
          <div class="zlc-coaching-box">
            <strong>Security Coaching Tip</strong>
            <p>${state.humanControls.coachingBanners
              ? "When sending an AI-drafted email through Connected Gmail, leave tokens masked in the AI thread — Zero-Leak restores original details only inside Gmail."
              : "Inline coaching banners are currently muted in this preview. Enable User Security Coaching to educate employees in real time."}</p>
          </div>
        </div>
      </div>

      <!-- Preserved Client-Project Code Masking Studio (Now Powered by Shared Engine!) -->
      <div class="zlc-panel-card">
        <div class="zlc-panel-head">
          <div>
            <h4>Client-Project Code Masking Studio (Shared Policy Engine)</h4>
            <p>Masks client identifiers, DB URIs, buckets, org scopes &amp; API secrets — obeys your active rules in <strong>Company Policies</strong> (try setting API Keys to <em>Block</em>!).</p>
          </div>
          <span class="zlc-tag local">Syntax-Safe · Reversible</span>
        </div>

        <div class="zlc-toolbar">
          <select id="zlcCodeProfile" class="zlc-select" aria-label="Client project profile">
            <option value="acme" ${state.codeProfile === "acme" ? "selected" : ""}>Client: AcmeCorp — Project Apollo</option>
            <option value="finbank" ${state.codeProfile === "finbank" ? "selected" : ""}>Client: FinBank — Core Ledger</option>
          </select>
          <select id="zlcCodeAgent" class="zlc-select" aria-label="Target AI coding agent">
            <option value="Claude Code" ${state.codeAgent === "Claude Code" ? "selected" : ""}>Agent: Claude Code</option>
            <option value="Cursor" ${state.codeAgent === "Cursor" ? "selected" : ""}>Agent: Cursor</option>
            <option value="VS Code Copilot" ${state.codeAgent === "VS Code Copilot" ? "selected" : ""}>Agent: VS Code Copilot</option>
          </select>
          <div class="zlc-sample-pills">
            <button type="button" class="zlc-pill-btn ${state.codeSample === "api" ? "active" : ""}" data-zlc-csample="api">API &amp; DB</button>
            <button type="button" class="zlc-pill-btn ${state.codeSample === "sdk" ? "active" : ""}" data-zlc-csample="sdk">SDK &amp; Auth</button>
            <button type="button" class="zlc-pill-btn ${state.codeSample === "env" ? "active" : ""}" data-zlc-csample="env">.env Config</button>
          </div>
        </div>

        <div class="zlc-alias-row">
          <span class="zlc-alias-label">Client Aliases:</span>
          ${state.codeAliases.map((a, idx) => `<span class="zlc-mini-chip">${esc(a)} <button type="button" class="zlc-chip-x" data-zlc-alias-rm="${idx}" aria-label="Remove ${esc(a)}">×</button></span>`).join("")}
          <form id="zlcAliasForm" class="zlc-inline-form">
            <input type="text" id="zlcAliasInput" class="zlc-input-sm" placeholder="Add alias…" maxlength="36" />
            <button type="submit" class="btn btn-dark btn-sm">Add</button>
          </form>
        </div>

        <label for="zlcCodeTextarea" class="sr-only">Developer source code input</label>
        <textarea id="zlcCodeTextarea" class="zlc-code-area" spellcheck="false">${esc(state.codeInput)}</textarea>

        <div class="zlc-btn-row" style="margin-top:10px;">
          <button type="button" class="btn btn-primary btn-sm" id="zlcEvalCodeBtn">Evaluate &amp; Mask Code →</button>
          ${ev && !ev.blocked && ev.maskedCount > 0 ? `<button type="button" class="btn btn-dark btn-sm" id="zlcRestoreCodeBtn">Simulate ${esc(state.codeAgent)} Patch &amp; Restore Locally</button>` : ""}
          ${ev ? `<span class="zlc-action-pill ${esc(ev.enforcedAction)}">Action: ${esc(ev.enforcedAction)} · Risk ${ev.riskScore}/100</span>` : ""}
        </div>

        ${ev && ev.blocked ? `
          <div class="zlc-alert-danger" style="margin-top:12px;">
            <strong>Blocked by Unified Policy (${esc(state.policy.version)}):</strong>
            ${ev.blockedCount} item(s) matched a category set to <strong>Block</strong>. Zero code was sent to ${esc(state.codeAgent)}.
          </div>
        ` : ""}

        ${ev && !ev.blocked ? `
          <div class="zlc-two-col" style="margin-top:14px;">
            <div class="zlc-code-out">
              <div class="zlc-code-out-head">What ${esc(state.codeAgent)} Sees (Sanitised) <span class="zlc-tag local">${ev.unmaskedRemaining === 0 ? "0 Masked Leaks Left" : "Review Needed"}</span></div>
              <pre>${esc(ev.sanitisedText)}</pre>
            </div>
            <div class="zlc-code-out">
              <div class="zlc-code-out-head">${state.codeRestored ? "Restored Locally in IDE (RAM)" : "Ephemeral Token Vault (RAM Only)"}</div>
              ${state.codeRestored ? `<pre>${esc(state.codeRestored.restoredText)}</pre>` : `<div class="vault-list" style="padding:10px;">${codeVaultRows}</div>`}
            </div>
          </div>
        ` : ""}
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 3: AI Agent Security (Pillar B — Honest Architecture & Roadmap)
     ------------------------------------------------------------------------ */
  function renderAgentSecurity() {
    const roadmap = [
      { cap: "MCP server discovery", status: "Planned", phase: "Phase 2", detail: "Identify local and enterprise Model Context Protocol servers connected to developer IDEs." },
      { cap: "MCP connection inventory", status: "Architecture Spec", phase: "Phase 2", detail: "Read-only inventory of configured endpoints, transport types, and declared tool scopes." },
      { cap: "AI agent identification", status: "Architecture Spec", phase: "Phase 2", detail: "Distinguish autonomous coding agents, copilots, and workflow bots by declared identity." },
      { cap: "Tool-access policies", status: "Planned", phase: "Phase 3", detail: "Apply the shared Zero-Leak policy engine to govern which tools an agent can invoke." },
      { cap: "Sensitive-data access controls", status: "Planned", phase: "Phase 3", detail: "Prevent agents from passing raw credentials, PII, or client records into external MCP tools." },
      { cap: "Agent activity records", status: "Planned", phase: "Phase 3", detail: "Privacy-safe metadata audit log linked to Investigation Centre (zero raw secrets stored)." },
      { cap: "Agent risk reporting", status: "Planned", phase: "Phase 4", detail: "Risk posture summaries by team, agent type, and policy violations." },
    ];

    return `
      <div class="zlc-section-intro">
        <div>
          <h3>AI Agent Security — Extensible Architecture &amp; Roadmap</h3>
          <p>Designed to extend the exact same detection and policy engine to autonomous AI agents and MCP workflows.</p>
        </div>
        <span class="zlc-tag planned">Pillar B · Roadmap Only</span>
      </div>

      <div class="zlc-honesty-banner">
        <strong>Transparency Notice:</strong> Live MCP server discovery and autonomous AI agent enforcement are <strong>not yet implemented or enabled</strong> in this build. No fake live agents, simulated MCP discoveries, or fabricated enforcement metrics are shown below.
      </div>

      <div class="zlc-panel-card">
        <div class="zlc-panel-head">
          <div><h4>Planned Enforcement Architecture</h4><p>Extends the same shared Zero-Leak policy engine used by Human AI Security</p></div>
        </div>
        <div class="zlc-arch-flow">
          <div class="zlc-arch-node">
            <span class="zlc-arch-step">01</span>
            <strong>AI Agent / IDE</strong>
            <small>Cursor, Claude Code, custom workflow agents</small>
          </div>
          <div class="zlc-arch-arrow">→</div>
          <div class="zlc-arch-node highlight">
            <span class="zlc-arch-step">02 · PLANNED GATE</span>
            <strong>Zero-Leak Local Policy Gate</strong>
            <small>Shared Engine (${esc(state.policy.version)}) · Tokenise or Block</small>
          </div>
          <div class="zlc-arch-arrow">→</div>
          <div class="zlc-arch-node">
            <span class="zlc-arch-step">03</span>
            <strong>MCP Server / Tool</strong>
            <small>Receives sanitised parameters only</small>
          </div>
          <div class="zlc-arch-arrow">→</div>
          <div class="zlc-arch-node">
            <span class="zlc-arch-step">04</span>
            <strong>Investigation Centre</strong>
            <small>Metadata-only event record</small>
          </div>
        </div>
      </div>

      <div class="zlc-panel-card">
        <div class="zlc-panel-head">
          <div><h4>AI Agent Security Capability Roadmap</h4><p>Clear milestone status — shipped only after real implementation &amp; testing</p></div>
        </div>
        <div class="zlc-table-wrap">
          <table class="zlc-table">
            <thead>
              <tr><th>Capability</th><th>Status</th><th>Target Phase</th><th>Architecture Scope</th></tr>
            </thead>
            <tbody>
              ${roadmap
                .map(
                  (r) => `
                <tr>
                  <td><strong>${esc(r.cap)}</strong></td>
                  <td><span class="zlc-tag ${r.status === "Architecture Spec" ? "beta" : "planned"}">${esc(r.status)}</span></td>
                  <td class="mono">${esc(r.phase)}</td>
                  <td>${esc(r.detail)}</td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 4: Data Protection & Classification (Pillar C — Shared Engine Live)
     ------------------------------------------------------------------------ */
  function renderDataProtection() {
    const canEdit = state.roleMode === "admin";
    const r = state.dpResult;

    return `
      <div class="zlc-section-intro">
        <div>
          <h3>Data Protection &amp; Classification — Unified Engine</h3>
          <p>One classification taxonomy and one policy action set (<strong>Detect, Warn, Mask, Block</strong>) applied consistently across prompts, code inputs, and documents.</p>
        </div>
        <span class="zlc-tag local">Pillar C · Live Local Engine</span>
      </div>

      <div class="zlc-panel-card">
        <div class="zlc-panel-head">
          <div>
            <h4>Live Multi-Workflow Sanitisation Tester</h4>
            <p>Test how Policy <strong>${esc(state.policy.version)}</strong> evaluates prompts, source code, or document text locally</p>
          </div>
          <div class="zlc-sample-pills">
            <button type="button" class="zlc-pill-btn ${state.dpWorkflow === "prompt" ? "active" : ""}" data-zlc-dpwf="prompt">Prompt</button>
            <button type="button" class="zlc-pill-btn ${state.dpWorkflow === "code" ? "active" : ""}" data-zlc-dpwf="code">Source Code</button>
            <button type="button" class="zlc-pill-btn ${state.dpWorkflow === "document" ? "active" : ""}" data-zlc-dpwf="document">Document</button>
          </div>
        </div>
        <label for="zlcDpInput" class="sr-only">Text to evaluate against unified policy</label>
        <textarea id="zlcDpInput" class="zlc-code-area" style="min-height:92px;" spellcheck="false">${esc(state.dpInput)}</textarea>
        <div class="zlc-btn-row" style="margin-top:10px;">
          <button type="button" class="btn btn-primary btn-sm" id="zlcRunDpBtn">Run Unified Engine →</button>
          <span class="zlc-muted-note">Emits a metadata-only event to Investigation Centre (0 original values stored).</span>
        </div>

        ${r ? `
          <div class="zlc-dp-results">
            <div class="zlc-dp-score-bar">
              <div><span class="zlc-risk-pill ${esc(r.riskLevel)}">${esc(r.riskLevel)} risk · ${r.riskScore}/100</span></div>
              <div><span class="zlc-action-pill ${esc(r.enforcedAction)}">Enforced: ${esc(r.enforcedAction)}</span></div>
              <div><strong>${r.detectedCount}</strong> detected · <strong>${r.maskedCount}</strong> masked · <strong>${r.blockedCount}</strong> blocked</div>
            </div>
            <div class="zlc-chip-row">
              ${r.categories.length > 0
                ? r.categories.map((c) => `<span class="zlc-mini-chip">${esc(c.label)}: ${c.count} (${esc(c.action)})</span>`).join("")
                : '<span class="zlc-muted-note">No sensitive categories matched.</span>'}
            </div>
            ${r.blocked ? `
              <div class="zlc-alert-danger">
                <strong>Workflow Blocked by Policy ${esc(r.policyVersion)}:</strong> One or more matched categories are configured to <strong>Block</strong>. Nothing was passed downstream.
              </div>
            ` : `
              <div class="zlc-code-out" style="margin-top:10px;">
                <div class="zlc-code-out-head">Sanitised Output (${esc(r.workflow)}) <span class="zlc-tag ${r.unmaskedRemaining === 0 ? "local" : "warn"}">${esc(r.verification.sanitisedStatus)}</span></div>
                <pre>${esc(r.sanitisedText)}</pre>
              </div>
            `}
          </div>
        ` : ""}
      </div>

      <div class="zlc-panel-card">
        <div class="zlc-panel-head">
          <div>
            <h4>Shared Classification Taxonomy (${Engine.CLASSIFICATION_CATEGORIES.length} Categories)</h4>
            <p>${canEdit ? "Changing an action here updates the single policy across the entire platform immediately." : "Read-only in Employee View. Switch to Admin View to edit company policies."}</p>
          </div>
        </div>
        <div class="zlc-table-wrap">
          <table class="zlc-table">
            <thead>
              <tr><th>Category</th><th>Severity</th><th>Action</th><th>Enabled</th></tr>
            </thead>
            <tbody>
              ${Engine.CLASSIFICATION_CATEGORIES.map((cat) => {
                const rule = state.policy.categories[cat.id];
                return `
                  <tr>
                    <td>
                      <strong>${esc(cat.label)}</strong>
                      <div class="zlc-cell-sub">${esc(cat.description)}</div>
                    </td>
                    <td><span class="zlc-risk-pill ${esc(rule.severity)}">${esc(rule.severity)}</span></td>
                    <td>
                      <select class="zlc-select-sm" data-zlc-cat-action="${cat.id}" ${canEdit ? "" : "disabled"}>
                        ${["detect", "warn", "mask", "block"].map((act) => `<option value="${act}" ${rule.action === act ? "selected" : ""}>${act.charAt(0).toUpperCase() + act.slice(1)}</option>`).join("")}
                      </select>
                    </td>
                    <td>
                      <label class="switch" aria-label="Toggle ${esc(cat.label)}">
                        <input type="checkbox" data-zlc-cat-enable="${cat.id}" ${rule.enabled ? "checked" : ""} ${canEdit ? "" : "disabled"} />
                        <span class="switch-slider"></span>
                      </label>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 5: Investigation Centre (Pillar D — Admin Only, Metadata Only)
     ------------------------------------------------------------------------ */
  function getFilteredEvents() {
    const q = state.filters.search.trim().toLowerCase();
    const now = Date.now();
    return state.events.filter((ev) => {
      if (state.filters.risk !== "all" && ev.riskLevel !== state.filters.risk) return false;
      if (state.filters.source !== "all" && ev.source !== state.filters.source) return false;
      if (state.filters.category !== "all" && !ev.categories.includes(state.filters.category)) return false;
      if (state.filters.date !== "all") {
        const ageMs = now - new Date(ev.timestamp).getTime();
        if (state.filters.date === "today" && ageMs > 24 * 3600 * 1000) return false;
        if (state.filters.date === "7d" && ageMs > 7 * 24 * 3600 * 1000) return false;
        if (state.filters.date === "30d" && ageMs > 30 * 24 * 3600 * 1000) return false;
      }
      if (q) {
        const hay = `${ev.id} ${ev.app} ${ev.workflow} ${ev.team} ${ev.action} ${ev.categories.join(" ")} ${ev.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderInvestigation() {
    const rows = getFilteredEvents();
    const allCats = [...new Set(state.events.flatMap((e) => e.categories))].sort();

    return `
      <div class="zlc-section-intro">
        <div>
          <h3>Investigation Centre — Privacy-Safe Security Intelligence</h3>
          <p>Search events, review policy actions, audit policy changes, and export incident reports without storing original prompts or secrets.</p>
        </div>
        <div class="zlc-btn-row">
          <button type="button" class="btn btn-outline btn-sm" id="zlcExportJsonBtn">Export JSON</button>
          <button type="button" class="btn btn-primary btn-sm" id="zlcExportCsvBtn">Export CSV</button>
        </div>
      </div>

      <div class="zlc-privacy-banner">
        <strong>Zero-Secret Investigation Guarantee:</strong> Records below contain only event IDs, category labels, policy versions, risk scores, and action metadata. Original sensitive prompts, emails, API keys, and code are <strong>never retained</strong>.
      </div>

      <div class="zlc-panel-card">
        <div class="zlc-filter-bar">
          <input type="search" id="zlcInvSearch" class="zlc-input" placeholder="Search event ID, app, team, category…" value="${esc(state.filters.search)}" />
          <select id="zlcInvDate" class="zlc-select-sm" aria-label="Filter by date">
            <option value="all" ${state.filters.date === "all" ? "selected" : ""}>All Dates</option>
            <option value="today" ${state.filters.date === "today" ? "selected" : ""}>Last 24 Hours</option>
            <option value="7d" ${state.filters.date === "7d" ? "selected" : ""}>Last 7 Days</option>
            <option value="30d" ${state.filters.date === "30d" ? "selected" : ""}>Last 30 Days</option>
          </select>
          <select id="zlcInvCat" class="zlc-select-sm" aria-label="Filter by category">
            <option value="all">All Categories</option>
            ${allCats.map((c) => `<option value="${esc(c)}" ${state.filters.category === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
          </select>
          <select id="zlcInvRisk" class="zlc-select-sm" aria-label="Filter by risk level">
            <option value="all">All Risk Levels</option>
            <option value="critical" ${state.filters.risk === "critical" ? "selected" : ""}>Critical</option>
            <option value="high" ${state.filters.risk === "high" ? "selected" : ""}>High</option>
            <option value="medium" ${state.filters.risk === "medium" ? "selected" : ""}>Medium</option>
            <option value="low" ${state.filters.risk === "low" ? "selected" : ""}>Low</option>
          </select>
          <select id="zlcInvSource" class="zlc-select-sm" aria-label="Filter by event source">
            <option value="all" ${state.filters.source === "all" ? "selected" : ""}>All Sources</option>
            <option value="local_session" ${state.filters.source === "local_session" ? "selected" : ""}>Live Session</option>
            <option value="sample" ${state.filters.source === "sample" ? "selected" : ""}>Sample Metadata</option>
          </select>
          <button type="button" class="btn btn-outline btn-sm" id="zlcInvClearBtn">Reset</button>
        </div>

        <div class="zlc-table-wrap">
          ${rows.length === 0 ? `
            <div class="zlc-empty-state">
              <strong>No matching security events found</strong>
              <p>Try broadening your search terms or clearing the active filters.</p>
            </div>
          ` : `
            <table class="zlc-table">
              <thead>
                <tr><th>Event ID</th><th>Time</th><th>App / Workflow</th><th>Team</th><th>Categories</th><th>Action</th><th>Risk</th><th>Source</th></tr>
              </thead>
              <tbody>
                ${rows.map((e) => `
                  <tr>
                    <td class="mono">${esc(e.id)}</td>
                    <td class="zlc-nowrap">${esc(formatTime(e.timestamp))}</td>
                    <td><strong>${esc(e.app)}</strong><div class="zlc-cell-sub">${esc(e.workflow)}</div></td>
                    <td>${esc(e.team)}</td>
                    <td>${e.categories.map((c) => `<span class="zlc-mini-chip">${esc(c)}</span>`).join(" ") || "—"}</td>
                    <td><span class="zlc-action-pill ${esc(e.action)}">${esc(e.action.replace(/_/g, " "))}</span></td>
                    <td><span class="zlc-risk-pill ${esc(e.riskLevel)}">${esc(e.riskLevel)} (${e.riskScore})</span></td>
                    <td><span class="zlc-source-pill ${esc(e.source)}">${e.source === "local_session" ? "Live Session" : "Sample"}</span></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          `}
        </div>
      </div>

      <div class="zlc-panel-card">
        <div class="zlc-panel-head">
          <div><h4>Policy-Change History</h4><p>Audit log of every policy update made during this session</p></div>
        </div>
        <div class="zlc-table-wrap">
          <table class="zlc-table">
            <thead><tr><th>Version</th><th>Timestamp</th><th>Actor</th><th>Change Summary</th></tr></thead>
            <tbody>
              ${state.policyHistory.map((h) => `
                <tr>
                  <td class="mono"><strong>${esc(h.version)}</strong></td>
                  <td class="zlc-nowrap">${esc(formatTime(h.timestamp))}</td>
                  <td>${esc(h.actor)}</td>
                  <td>${esc(h.summary)}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 6: AI Applications
     ------------------------------------------------------------------------ */
  function renderApplications() {
    const q = state.appsSearch.trim().toLowerCase();
    const list = state.apps.filter((a) => !q || `${a.name} ${a.group} ${a.status}`.toLowerCase().includes(q));
    return `
      <div class="zlc-section-intro">
        <div>
          <h3>AI Applications Directory</h3>
          <p>Review browser extension targets, IDE coding workflows, and planned business application integrations honestly labeled by readiness.</p>
        </div>
        <input type="search" id="zlcAppsSearch" class="zlc-input" style="max-width:240px;" placeholder="Filter AI applications…" value="${esc(state.appsSearch)}" />
      </div>
      <div class="zlc-panel-card">
        <div class="zlc-table-wrap">
          ${list.length === 0 ? `<div class="zlc-empty-state"><strong>No AI applications match "${esc(state.appsSearch)}"</strong><p>Clear the search box to view all supported and planned targets.</p></div>` : `
            <table class="zlc-table">
              <thead><tr><th>Application</th><th>Category</th><th>Readiness Status</th><th>Coverage Scope</th><th>Policy Scope</th></tr></thead>
              <tbody>
                ${list.map((a) => `
                  <tr>
                    <td><strong>${esc(a.name)}</strong></td>
                    <td>${esc(a.group)}</td>
                    <td><span class="zlc-tag ${esc(a.tone)}">${esc(a.status)}</span></td>
                    <td>${esc(a.coverage)}</td>
                    <td>
                      <label class="switch" aria-label="Monitor ${esc(a.name)}">
                        <input type="checkbox" data-zlc-app-mon="${a.id}" ${a.monitored ? "checked" : ""} ${state.roleMode === "admin" ? "" : "disabled"} />
                        <span class="switch-slider"></span>
                      </label>
                    </td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          `}
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 7: Company Policies (Admin Only — Unified Policy System)
     ------------------------------------------------------------------------ */
  function renderPolicies() {
    return `
      <div class="zlc-section-intro">
        <div>
          <h3>Company Policies — Single Unified Policy System</h3>
          <p>Every rule change here updates <strong>${esc(state.policy.version)}</strong> across the Interactive Demo, Data Protection Tester, and Client Code Masking Studio simultaneously.</p>
        </div>
        <div class="zlc-btn-row">
          <button type="button" class="btn btn-outline btn-sm" id="zlcPresetStrictBtn">Strict Block Secrets</button>
          <button type="button" class="btn btn-outline btn-sm" id="zlcPresetAuditBtn">Detect Only</button>
          <button type="button" class="btn btn-primary btn-sm" id="zlcPresetBalancedBtn">Balanced Reversible</button>
        </div>
      </div>

      <div class="zlc-panel-card">
        <div class="zlc-panel-head">
          <div><h4>Category Actions (Reused Across All Supported Workflows)</h4><p>Choose Detect, Warn, Mask (reversible tokenisation), or Block</p></div>
          <span class="zlc-tag local">Policy ${esc(state.policy.version)}</span>
        </div>
        <div class="zlc-table-wrap">
          <table class="zlc-table">
            <thead><tr><th>Data Category</th><th>Severity</th><th>Action</th><th>Active</th></tr></thead>
            <tbody>
              ${Engine.CLASSIFICATION_CATEGORIES.map((cat) => {
                const rule = state.policy.categories[cat.id];
                return `
                  <tr>
                    <td><strong>${esc(cat.label)}</strong><div class="zlc-cell-sub">${esc(cat.description)}</div></td>
                    <td><span class="zlc-risk-pill ${esc(rule.severity)}">${esc(rule.severity)}</span></td>
                    <td>
                      <div class="zlc-seg-group" role="group" aria-label="Action for ${esc(cat.label)}">
                        ${["detect", "warn", "mask", "block"].map((act) => `
                          <button type="button" class="zlc-seg-btn ${rule.action === act ? "active act-" + act : ""}" data-zlc-pol-btn="${cat.id}:${act}">${act}</button>
                        `).join("")}
                      </div>
                    </td>
                    <td>
                      <label class="switch" aria-label="Enable ${esc(cat.label)}">
                        <input type="checkbox" data-zlc-cat-enable="${cat.id}" ${rule.enabled ? "checked" : ""} />
                        <span class="switch-slider"></span>
                      </label>
                    </td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="zlc-panel-card">
        <div class="zlc-panel-head">
          <div><h4>Portable Policy JSON Bundle</h4><p>Single schema designed to sync across browser extensions and future enterprise gateways</p></div>
          <button type="button" class="btn btn-outline btn-sm" id="zlcCopyPolicyJsonBtn">Copy JSON</button>
        </div>
        <pre class="zlc-json-pre">${esc(JSON.stringify(state.policy, null, 2))}</pre>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 8: Users and Teams (Admin Only — RBAC Separation)
     ------------------------------------------------------------------------ */
  function renderUsersTeams() {
    const matrix = [
      { cap: "Use local reversible tokenisation & Gmail bridge", emp: true, admin: true, auditor: false },
      { cap: "View personal coaching tips & AI app status", emp: true, admin: true, auditor: false },
      { cap: "Edit unified company-wide masking/block policies", emp: false, admin: true, auditor: false },
      { cap: "Search privacy-safe Investigation Centre events", emp: false, admin: true, auditor: true },
      { cap: "Export sanitized JSON/CSV incident reports", emp: false, admin: true, auditor: true },
      { cap: "Manage team seats, SSO, and integrations", emp: false, admin: true, auditor: false },
    ];
    const teams = [
      { team: "Engineering", seats: "18 (Sample)", apps: "Claude Code, Cursor, ChatGPT", policy: "Strict Code Secrets + API Keys" },
      { team: "Sales & Success", seats: "12 (Sample)", apps: "ChatGPT, Gmail Bridge (Sim)", policy: "PII + Financial Reversible Mask" },
      { team: "HR & Recruitment", seats: "6 (Sample)", apps: "Claude, ChatGPT", policy: "Candidate PII + Salary Protection" },
      { team: "Finance & Legal", seats: "5 (Sample)", apps: "Claude, Gmail Bridge (Sim)", policy: "Invoices + M&A Confidential Mask" },
    ];
    return `
      <div class="zlc-section-intro">
        <div>
          <h3>Users and Teams — Role-Based Access Control</h3>
          <p>Administrator controls are strictly separated from employee workflows. Preview the restricted experience right now.</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="zlcTryEmpViewBtn">Preview Employee View →</button>
      </div>
      <div class="zlc-panel-card">
        <div class="zlc-panel-head"><div><h4>Role Permissions Matrix</h4><p>Security Auditor role is planned for Enterprise SSO deployments</p></div></div>
        <div class="zlc-table-wrap">
          <table class="zlc-table">
            <thead><tr><th>Capability</th><th>Employee</th><th>Administrator</th><th>Security Auditor (Planned)</th></tr></thead>
            <tbody>
              ${matrix.map((m) => `
                <tr>
                  <td>${esc(m.cap)}</td>
                  <td>${m.emp ? '<span class="zlc-tag local">Allowed</span>' : '<span class="zlc-tag muted">Restricted</span>'}</td>
                  <td>${m.admin ? '<span class="zlc-tag local">Allowed</span>' : '<span class="zlc-tag muted">Restricted</span>'}</td>
                  <td>${m.auditor ? '<span class="zlc-tag beta">Planned</span>' : '<span class="zlc-tag muted">No</span>'}</td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
      <div class="zlc-panel-card">
        <div class="zlc-panel-head"><div><h4>Team Policy Scopes (Illustrative Org Preview)</h4><p>Directory sync via Google Workspace / Microsoft Entra is planned</p></div></div>
        <div class="zlc-table-wrap">
          <table class="zlc-table">
            <thead><tr><th>Team</th><th>Seats</th><th>Primary AI Tools</th><th>Assigned Policy Profile</th></tr></thead>
            <tbody>
              ${teams.map((t) => `
                <tr><td><strong>${esc(t.team)}</strong></td><td>${esc(t.seats)}</td><td>${esc(t.apps)}</td><td>${esc(t.policy)}</td></tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 9: Integrations (Admin Only)
     ------------------------------------------------------------------------ */
  function renderIntegrations() {
    const items = [
      { name: "Zero-Leak Core Privacy Engine", status: "Available Locally", tone: "local", desc: "Pure local JS module powering detection, classification, reversible tokenisation & deterministic restoration." },
      { name: "Connected Gmail Direct-Send Bridge", status: "Simulated Demo", tone: "beta", desc: "Keeps AI conversation history 100% masked while restoring original details only inside Gmail." },
      { name: "Chrome Browser Extension (MV3)", status: "Target Build", tone: "beta", desc: "Lightweight zero-portal browser extension designed to run automatically on supported AI web apps." },
      { name: "Firefox & Safari Extensions", status: "Planned", tone: "planned", desc: "Cross-browser builds planned after Chrome MV3 verification." },
      { name: "IDE Coding Hooks (Cursor / Claude Code / VS Code)", status: "Architecture / Roadmap", tone: "planned", desc: "Shared policy engine integration for AI coding agents and local workspace patching." },
      { name: "Google Workspace & Microsoft Entra SSO", status: "Planned", tone: "planned", desc: "Centralized org provisioning, seat management, and role assignment." },
      { name: "OpenTelemetry Metadata Export", status: "Planned", tone: "planned", desc: "SIEM-compatible export of strictly privacy-safe event metadata (never original prompts)." },
    ];
    return `
      <div class="zlc-section-intro">
        <div><h3>Integrations &amp; Platform Connectors</h3><p>Honest status across local capabilities, interactive simulations, and upcoming enterprise connectors.</p></div>
      </div>
      <div class="zlc-integrations-grid">
        ${items.map((it) => `
          <article class="zlc-int-card">
            <div class="zlc-int-head"><strong>${esc(it.name)}</strong><span class="zlc-tag ${esc(it.tone)}">${esc(it.status)}</span></div>
            <p>${esc(it.desc)}</p>
          </article>
        `).join("")}
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     VIEW 10: Settings (Admin Only)
     ------------------------------------------------------------------------ */
  function renderSettings() {
    return `
      <div class="zlc-section-intro">
        <div><h3>Platform Settings &amp; Privacy Guarantees</h3><p>Immutable local-first protections ensure raw sensitive data is never logged or persisted.</p></div>
      </div>
      <div class="zlc-panel-card">
        <div class="zlc-toggle-list">
          <div class="zlc-toggle-row">
            <div><strong>Store Original Sensitive Prompts in Audit Logs</strong><span>Locked OFF permanently — Investigation Centre stores metadata and event IDs only.</span></div>
            <span class="zlc-tag local">Locked OFF</span>
          </div>
          <div class="zlc-toggle-row">
            <div><strong>Local Browser RAM Processing Only</strong><span>Zero outbound telemetry, cookies, or localStorage persistence for token mappings.</span></div>
            <span class="zlc-tag local">Always ON</span>
          </div>
          <div class="zlc-toggle-row">
            <div><strong>Block Notifications &amp; Rationale</strong><span>Show plain-English reason codes when a policy blocks an AI submission.</span></div>
            <label class="switch" aria-label="Block notifications">
              <input type="checkbox" id="zlcSetNotify" ${state.settings.notifyOnBlock ? "checked" : ""} />
              <span class="switch-slider"></span>
            </label>
          </div>
          <div class="zlc-toggle-row">
            <div><strong>Ephemeral Vault Auto-Clear Timeout</strong><span>Planned extension preference for clearing inactive RAM token maps.</span></div>
            <select id="zlcSetTimeout" class="zlc-select-sm" aria-label="Auto-clear timeout">
              <option value="5" ${state.settings.autoClearVaultMinutes === 5 ? "selected" : ""}>5 minutes</option>
              <option value="15" ${state.settings.autoClearVaultMinutes === 15 ? "selected" : ""}>15 minutes</option>
              <option value="30" ${state.settings.autoClearVaultMinutes === 30 ? "selected" : ""}>30 minutes</option>
            </select>
          </div>
        </div>
        <div class="zlc-btn-row" style="margin-top:16px;">
          <button type="button" class="btn btn-outline btn-sm" id="zlcResetDemoBtn">Reset Policies &amp; Sample Events</button>
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Main Content Dispatcher + Event Binding
     ------------------------------------------------------------------------ */
  function renderMainContent() {
    const main = root.querySelector("#zlcMain");
    if (!main) return;
    const item = NAV_ITEMS.find((i) => i.id === state.activeNav) || NAV_ITEMS[0];

    if (state.roleMode === "employee" && item.adminOnly) {
      main.innerHTML = renderRestrictedView(item);
      bindContentEvents(main);
      return;
    }

    const views = {
      overview: renderOverview,
      "human-ai": renderHumanAi,
      "agent-security": renderAgentSecurity,
      "data-protection": renderDataProtection,
      investigation: renderInvestigation,
      applications: renderApplications,
      policies: renderPolicies,
      "users-teams": renderUsersTeams,
      integrations: renderIntegrations,
      settings: renderSettings,
    };
    main.innerHTML = (views[state.activeNav] || renderOverview)();
    bindContentEvents(main);
  }

  function renderAll() {
    const side = root.querySelector("#zlcSidebar");
    const top = root.querySelector("#zlcTopbar");
    if (side) {
      side.innerHTML = renderSidebar();
      side.classList.toggle("is-open", state.sidebarOpenMobile);
      side.querySelectorAll("[data-zlc-nav]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.activeNav = btn.dataset.zlcNav;
          state.sidebarOpenMobile = false;
          renderAll();
        });
      });
    }
    if (top) {
      top.innerHTML = renderTopbar();
      const mob = top.querySelector("#zlcMobileNavBtn");
      if (mob) {
        mob.addEventListener("click", () => {
          state.sidebarOpenMobile = !state.sidebarOpenMobile;
          side.classList.toggle("is-open", state.sidebarOpenMobile);
        });
      }
      top.querySelectorAll("[data-zlc-role]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.roleMode = btn.dataset.zlcRole;
          notify(`Switched console preview to ${state.roleMode === "admin" ? "Administrator" : "Employee"} View.`);
          renderAll();
        });
      });
    }
    renderMainContent();
  }

  function runCodeEvaluation(doRestore) {
    const vault = Engine.createEmptyVault();
    const res = Engine.evaluatePolicy(state.codeInput, {
      workflow: "code",
      policy: state.policy,
      vault,
      clientNames: state.codeAliases,
      customTerms: state.codeAliases,
      blocklistEnabled: true,
    });
    state.codeEval = res;
    state.codeRestored = null;

    if (doRestore && !res.blocked && res.maskedCount > 0) {
      const patchNote = `// [${state.codeAgent} Simulated Patch — retry & validation added safely]\n`;
      state.codeRestored = Engine.restoreTokens(`${patchNote}${res.sanitisedText}`, vault, {
        expectedTokens: [...vault.tokenToOriginal.keys()],
      });
    }

    if (res.detectedCount > 0) {
      recordEvent({
        workflow: "code",
        app: state.codeAgent,
        actorRole: state.roleMode,
        team: "Engineering",
        categories: res.categories.map((c) => c.label),
        findingCount: res.detectedCount,
        maskedCount: res.maskedCount,
        action: res.enforcedAction,
        riskScore: res.riskScore,
        riskLevel: res.riskLevel,
        status: res.verification.sanitisedStatus,
        note: `Shared policy engine evaluated code input (${state.codeProfile}).`,
      });
    }
    renderMainContent();
  }

  function bindContentEvents(main) {
    main.querySelectorAll("[data-zlc-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeNav = btn.dataset.zlcJump;
        renderAll();
      });
    });

    const swAdmin = main.querySelector("#zlcSwitchToAdminBtn");
    if (swAdmin) {
      swAdmin.addEventListener("click", () => {
        state.roleMode = "admin";
        renderAll();
      });
    }
    const tryEmp = main.querySelector("#zlcTryEmpViewBtn");
    if (tryEmp) {
      tryEmp.addEventListener("click", () => {
        state.roleMode = "employee";
        state.activeNav = "human-ai";
        notify("Switched to Employee View — admin tabs are now restricted.");
        renderAll();
      });
    }

    // Human AI Security controls
    main.querySelectorAll("[data-zlc-human-toggle]").forEach((chk) => {
      chk.addEventListener("change", () => {
        state.humanControls[chk.dataset.zlcHumanToggle] = chk.checked;
        renderMainContent();
      });
    });

    const codeProfile = main.querySelector("#zlcCodeProfile");
    if (codeProfile) {
      codeProfile.addEventListener("change", () => {
        state.codeProfile = codeProfile.value;
        state.codeAliases = [...CODE_PROFILES[state.codeProfile].aliases];
        state.codeInput = CODE_PROFILES[state.codeProfile].samples[state.codeSample].code;
        state.codeEval = null;
        state.codeRestored = null;
        renderMainContent();
      });
    }
    const codeAgent = main.querySelector("#zlcCodeAgent");
    if (codeAgent) {
      codeAgent.addEventListener("change", () => {
        state.codeAgent = codeAgent.value;
        renderMainContent();
      });
    }
    main.querySelectorAll("[data-zlc-csample]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.codeSample = btn.dataset.zlcCsample;
        state.codeInput = CODE_PROFILES[state.codeProfile].samples[state.codeSample].code;
        state.codeEval = null;
        state.codeRestored = null;
        renderMainContent();
      });
    });
    const codeArea = main.querySelector("#zlcCodeTextarea");
    if (codeArea) {
      codeArea.addEventListener("input", () => {
        state.codeInput = codeArea.value;
      });
    }
    main.querySelectorAll("[data-zlc-alias-rm]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.codeAliases.splice(Number(btn.dataset.zlcAliasRm), 1);
        renderMainContent();
      });
    });
    const aliasForm = main.querySelector("#zlcAliasForm");
    if (aliasForm) {
      aliasForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const inp = main.querySelector("#zlcAliasInput");
        const val = inp ? inp.value.trim() : "";
        if (!val) return;
        if (!state.codeAliases.some((a) => a.toLowerCase() === val.toLowerCase())) {
          state.codeAliases.push(val);
        }
        renderMainContent();
      });
    }
    const evalCodeBtn = main.querySelector("#zlcEvalCodeBtn");
    if (evalCodeBtn) evalCodeBtn.addEventListener("click", () => runCodeEvaluation(false));
    const restoreCodeBtn = main.querySelector("#zlcRestoreCodeBtn");
    if (restoreCodeBtn) restoreCodeBtn.addEventListener("click", () => runCodeEvaluation(true));

    // Data Protection shared tester
    main.querySelectorAll("[data-zlc-dpwf]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.dpWorkflow = btn.dataset.zlcDpwf;
        state.dpInput = DOC_SAMPLES[state.dpWorkflow];
        state.dpResult = null;
        renderMainContent();
      });
    });
    const dpInput = main.querySelector("#zlcDpInput");
    if (dpInput) {
      dpInput.addEventListener("input", () => {
        state.dpInput = dpInput.value;
      });
    }
    const runDpBtn = main.querySelector("#zlcRunDpBtn");
    if (runDpBtn) {
      runDpBtn.addEventListener("click", () => {
        const res = Engine.evaluatePolicy(state.dpInput, {
          workflow: state.dpWorkflow,
          policy: state.policy,
          clientNames: ["AcmeCorp", "FinBank"],
          customTerms: ["Project Apollo"],
          blocklistEnabled: true,
        });
        state.dpResult = res;
        recordEvent({
          workflow: state.dpWorkflow,
          app: state.dpWorkflow === "code" ? "IDE Engine Tester" : state.dpWorkflow === "document" ? "Document Sanitiser" : "Prompt Engine Tester",
          actorRole: state.roleMode,
          team: state.roleMode === "admin" ? "Security" : "General",
          categories: res.categories.map((c) => c.label),
          findingCount: res.detectedCount,
          maskedCount: res.maskedCount,
          action: res.enforcedAction,
          riskScore: res.riskScore,
          riskLevel: res.riskLevel,
          status: res.verification.sanitisedStatus,
          note: `Evaluated via shared engine (${state.dpWorkflow} workflow).`,
        });
        notify(`Unified engine applied "${res.enforcedAction}" (${res.detectedCount} findings, metadata logged).`);
        renderMainContent();
      });
    }

    // Shared Policy Category edits (from Data Protection OR Company Policies)
    main.querySelectorAll("[data-zlc-cat-action]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const catId = sel.dataset.zlcCatAction;
        const prev = state.policy.categories[catId].action;
        state.policy.categories[catId].action = sel.value;
        bumpPolicyVersion(`${catId}: ${prev} → ${sel.value}`);
        notify(`Policy ${state.policy.version} updated: ${catId} set to ${sel.value}.`);
        renderAll();
      });
    });
    main.querySelectorAll("[data-zlc-cat-enable]").forEach((chk) => {
      chk.addEventListener("change", () => {
        const catId = chk.dataset.zlcCatEnable;
        state.policy.categories[catId].enabled = chk.checked;
        bumpPolicyVersion(`${catId}: ${chk.checked ? "enabled" : "disabled"}`);
        notify(`Policy ${state.policy.version} updated.`);
        renderAll();
      });
    });
    main.querySelectorAll("[data-zlc-pol-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [catId, act] = btn.dataset.zlcPolBtn.split(":");
        const prev = state.policy.categories[catId].action;
        if (prev === act) return;
        state.policy.categories[catId].action = act;
        state.policy.categories[catId].enabled = true;
        bumpPolicyVersion(`${catId}: ${prev} → ${act}`);
        notify(`Policy ${state.policy.version} applied across all workflows.`);
        renderAll();
      });
    });

    const pStrict = main.querySelector("#zlcPresetStrictBtn");
    if (pStrict) {
      pStrict.addEventListener("click", () => {
        state.policy.categories.api_credentials.action = "block";
        state.policy.categories.source_secrets.action = "block";
        state.policy.categories.pii.action = "mask";
        state.policy.categories.financial.action = "mask";
        bumpPolicyVersion("Preset applied: Strict Block Secrets (API Keys & Code Secrets → block).");
        notify(`Applied Strict preset (${state.policy.version}). Try the Demo or Code Masking Studio!`);
        renderAll();
      });
    }
    const pAudit = main.querySelector("#zlcPresetAuditBtn");
    if (pAudit) {
      pAudit.addEventListener("click", () => {
        Object.keys(state.policy.categories).forEach((k) => {
          state.policy.categories[k].action = "detect";
          state.policy.categories[k].enabled = true;
        });
        bumpPolicyVersion("Preset applied: Detect Only (audit mode).");
        notify(`Applied Detect Only preset (${state.policy.version}).`);
        renderAll();
      });
    }
    const pBal = main.querySelector("#zlcPresetBalancedBtn");
    if (pBal) {
      pBal.addEventListener("click", () => {
        const def = Engine.createDefaultPolicy(state.policy.version);
        state.policy.categories = def.categories;
        bumpPolicyVersion("Preset applied: Balanced Reversible Masking.");
        notify(`Applied Balanced Reversible preset (${state.policy.version}).`);
        renderAll();
      });
    }
    const copyPol = main.querySelector("#zlcCopyPolicyJsonBtn");
    if (copyPol) {
      copyPol.addEventListener("click", () => {
        const txt = JSON.stringify(state.policy, null, 2);
        if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
        notify("Copied unified policy JSON bundle.");
      });
    }

    // Investigation Centre filters & exports
    const invSearch = main.querySelector("#zlcInvSearch");
    if (invSearch) {
      invSearch.addEventListener("input", () => {
        state.filters.search = invSearch.value;
        const pos = invSearch.selectionStart;
        renderMainContent();
        const next = main.querySelector("#zlcInvSearch");
        if (next) { next.focus(); next.setSelectionRange(pos, pos); }
      });
    }
    const bindSel = (id, key) => {
      const el = main.querySelector(id);
      if (el) el.addEventListener("change", () => { state.filters[key] = el.value; renderMainContent(); });
    };
    bindSel("#zlcInvDate", "date");
    bindSel("#zlcInvCat", "category");
    bindSel("#zlcInvRisk", "risk");
    bindSel("#zlcInvSource", "source");

    const invClear = main.querySelector("#zlcInvClearBtn");
    if (invClear) {
      invClear.addEventListener("click", () => {
        state.filters = { search: "", date: "all", category: "all", risk: "all", source: "all" };
        renderMainContent();
      });
    }
    const expJson = main.querySelector("#zlcExportJsonBtn");
    if (expJson) {
      expJson.addEventListener("click", () => {
        const rows = getFilteredEvents();
        const out = Engine.exportIncidentReport(rows, "json");
        downloadText("zero-leak-incident-report.json", out, "application/json");
        notify(`Exported ${rows.length} privacy-safe events (JSON, 0 raw secrets).`);
      });
    }
    const expCsv = main.querySelector("#zlcExportCsvBtn");
    if (expCsv) {
      expCsv.addEventListener("click", () => {
        const rows = getFilteredEvents();
        const out = Engine.exportIncidentReport(rows, "csv");
        downloadText("zero-leak-incident-report.csv", out, "text/csv;charset=utf-8");
        notify(`Exported ${rows.length} privacy-safe events (CSV, 0 raw secrets).`);
      });
    }

    // AI Applications
    const appsSearch = main.querySelector("#zlcAppsSearch");
    if (appsSearch) {
      appsSearch.addEventListener("input", () => {
        state.appsSearch = appsSearch.value;
        const pos = appsSearch.selectionStart;
        renderMainContent();
        const next = main.querySelector("#zlcAppsSearch");
        if (next) { next.focus(); next.setSelectionRange(pos, pos); }
      });
    }
    main.querySelectorAll("[data-zlc-app-mon]").forEach((chk) => {
      chk.addEventListener("change", () => {
        const found = state.apps.find((a) => a.id === chk.dataset.zlcAppMon);
        if (found) found.monitored = chk.checked;
      });
    });

    // Settings
    const setNotify = main.querySelector("#zlcSetNotify");
    if (setNotify) setNotify.addEventListener("change", () => { state.settings.notifyOnBlock = setNotify.checked; });
    const setTimeoutEl = main.querySelector("#zlcSetTimeout");
    if (setTimeoutEl) setTimeoutEl.addEventListener("change", () => { state.settings.autoClearVaultMinutes = Number(setTimeoutEl.value); });
    const resetBtn = main.querySelector("#zlcResetDemoBtn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        state.policyVersionNum = 0;
        state.policy = Engine.createDefaultPolicy("v1.0");
        state.policyHistory = [
          { version: "v1.0", timestamp: new Date().toISOString(), actor: "admin@yourcompany.com", summary: "Console reset to baseline reversible policy." },
        ];
        state.events = makeSeededEvents();
        state.dpResult = null;
        state.codeEval = null;
        state.codeRestored = null;
        notify("Console demo data reset to baseline.");
        renderAll();
      });
    }
  }

  renderAll();
})();
