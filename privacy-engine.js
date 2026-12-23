/* ==========================================================================
   Zero-Leak AI Shield — Core Reversible Privacy Engine
   Pure, dependency-free UMD module (runs identically in Browser & Node.js).
   - 100% local in-memory processing (zero network calls, zero storage).
   - Context-preserving semantic tokenisation.
   - Single-pass deterministic restoration with explicit failure handling.
   - Privacy-safe verification summaries (never expose original values).
   ========================================================================== */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ZeroLeakPrivacyEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const EXACT_TOKEN_REGEX = /\[([A-Z][A-Z_]*_\d+)\]/g;
  const TOKEN_LIKE_REGEX =
    /\[([A-Za-z][A-Za-z0-9_ -]{1,22}[-_ ]\d+)\]/g;

  const PERSON_STOP_WORDS = new Set([
    "a", "an", "the", "my", "our", "your", "their", "this", "that", "all",
    "any", "new", "old", "next", "last", "please", "thank", "thanks", "team",
    "customer", "customers", "client", "clients", "user", "users", "support",
    "sales", "admin", "manager", "director", "founder", "ceo", "cto", "ciso",
    "hr", "legal", "finance", "engineering", "devops", "security", "project",
    "invoice", "account", "company", "organization", "organisation", "system",
    "server", "database", "production", "staging", "local", "internal",
    "external", "confidential", "private", "public", "urgent", "draft",
    "email", "phone", "call", "message", "report", "summary", "review",
    "meeting", "update", "follow", "followup", "regarding", "about", "worth",
    "salary", "compensation", "candidate", "applicant", "employee", "staff",
    "chatgpt", "claude", "gemini", "copilot", "perplexity", "cursor", "openai",
    "anthropic", "google", "microsoft", "apple", "chrome", "firefox", "safari",
    "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
    "january", "february", "march", "april", "may", "june", "july", "august",
    "september", "october", "november", "december", "q1", "q2", "q3", "q4",
    "sir", "madam", "everyone", "all", "anyone", "someone", "here", "there",
    "note", "subject", "dear", "hi", "hello", "hey", "best", "regards",
    "acmecorp", "acme", "finbank", "zero", "leak", "shield", "ai", "api",
    "sql", "db", "url", "id", "ssn", "cv", "resume", "pdf", "json", "csv",
    "aws", "gcp", "azure", "github", "slack", "jira", "notion", "stripe",
    "usd", "eur", "gbp", "inr", "billing", "payment", "refund", "onboarding",
  ]);

  const KNOWN_PROJECT_WORDS = new Set([
    "apollo", "zephyr", "phoenix", "atlas", "titan", "orion", "nova", "helix",
    "meridian", "vanguard", "aurora", "falcon", "ledger", "core",
  ]);

  function escapeRegex(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function rangesOverlap(start, end, ranges) {
    return ranges.some((r) => start < r.end && end > r.start);
  }

  function createEmptyVault() {
    return {
      tokenToOriginal: new Map(),
      originalToToken: new Map(),
      prefixCounts: {},
      createdAt: Date.now(),
    };
  }

  function clearVault(vault) {
    if (!vault || typeof vault !== "object") return createEmptyVault();
    if (vault.tokenToOriginal instanceof Map) vault.tokenToOriginal.clear();
    if (vault.originalToToken instanceof Map) vault.originalToToken.clear();
    vault.prefixCounts = {};
    return vault;
  }

  function allocateToken(vault, item) {
    const key = `${item.prefix}::${item.text.toLowerCase()}`;
    if (vault.originalToToken.has(key)) {
      return vault.originalToToken.get(key);
    }
    const next = (vault.prefixCounts[item.prefix] || 0) + 1;
    vault.prefixCounts[item.prefix] = next;
    const token = `[${item.prefix}_${next}]`;
    vault.tokenToOriginal.set(token, item.text);
    vault.originalToToken.set(key, token);
    return token;
  }

  function isValidPersonCandidate(candidate) {
    if (!candidate || candidate.length < 2 || candidate.length > 48) return false;
    const parts = candidate.trim().split(/\s+/);
    if (parts.length > 3) return false;
    return parts.every((part) => {
      if (!/^[A-Z][a-z]{1,24}$/.test(part)) return false;
      return !PERSON_STOP_WORDS.has(part.toLowerCase());
    });
  }

  function addMatch(matches, start, end, text, prefix, label, category) {
    if (!text || end <= start) return;
    if (rangesOverlap(start, end, matches)) return;
    matches.push({ start, end, text, prefix, label, category });
  }

  /**
   * Detect sensitive information locally in memory.
   * Preserves deterministic ordering and avoids overlapping detections.
   */
  function detectSensitiveItems(text, options) {
    const failedDetections = [];
    if (typeof text !== "string") {
      return { items: [], failedDetections: ["INVALID_INPUT_TYPE"] };
    }
    if (!text) return { items: [], failedDetections };

    const opts = options || {};
    const customTerms = Array.isArray(opts.customTerms) ? opts.customTerms : [];
    const blocklistEnabled = opts.blocklistEnabled !== false;
    const clientNames = Array.isArray(opts.clientNames) ? opts.clientNames : [];
    const matches = [];

    // Structured high-confidence detectors run first
    const rules = [
      {
        category: "db_credential",
        prefix: "DB_CRED",
        label: "DB Credential",
        regex:
          /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|mssql):\/\/[^\s"'`,;)]+/gi,
      },
      {
        category: "db_credential",
        prefix: "DB_CRED",
        label: "DB Credential",
        regex:
          /\b(?:DB_PASSWORD|DATABASE_PASSWORD|PGPASSWORD|MYSQL_PASSWORD|REDIS_PASSWORD|DB_PASS)\s*=\s*["']?[^\s"'`,;]+["']?/gi,
      },
      {
        category: "api_key",
        prefix: "API_KEY",
        label: "API Key",
        regex:
          /\b(?:sk-proj-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{12,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|Bearer\s+[A-Za-z0-9._-]{16,})/g,
      },
      {
        category: "email",
        prefix: "EMAIL",
        label: "Email",
        regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      },
      {
        category: "phone",
        prefix: "PHONE",
        label: "Phone",
        regex:
          /(?<!\w)(?:\+\d{1,3}[\s.-]?)(?:\(\d{2,4}\)[\s.-]?|\d{2,5}[\s.-])\d{3,5}(?:[\s.-]\d{3,5})?(?!\w)|(?<!\w)(?:\(\d{3}\)[\s.-]?|\d{3}[\s.-])\d{3}[\s.-]\d{4}(?!\w)/g,
      },
      {
        category: "invoice",
        prefix: "INVOICE",
        label: "Invoice",
        regex: /#?INV[-_ ]?\d{3,10}\b/gi,
      },
      {
        category: "ssn",
        prefix: "SSN",
        label: "SSN",
        regex: /\b\d{3}-\d{2}-\d{4}\b/g,
      },
      {
        category: "card",
        prefix: "CARD",
        label: "Card",
        regex: /\b(?:\d{4}[-\s]?){3}\d{4}\b/g,
      },
      {
        category: "amount",
        prefix: "AMOUNT",
        label: "Amount",
        regex:
          /(?:[$€£¥₹]|USD\s?|EUR\s?|GBP\s?|INR\s?)\s?\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?(?:[KMBkmb]|L|Cr)?\b|(?:[$€£¥₹]|USD\s?|EUR\s?|GBP\s?|INR\s?)\s?\d+(?:\.\d{1,2})?(?:[KMBkmb]|L|Cr)?\b/g,
      },
      {
        category: "org_scope",
        prefix: "ORG_SCOPE",
        label: "Org Package",
        regex: /@[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+/g,
      },
      {
        category: "bucket",
        prefix: "BUCKET",
        label: "Cloud Bucket",
        regex: /\b(?:s3|gs):\/\/[A-Za-z0-9._-]+(?:\/[^\s"'`,;)]*)?/gi,
      },
      {
        category: "project",
        prefix: "PROJECT",
        label: "Project",
        regex: /\bProject\s+([A-Z][A-Za-z0-9_-]{2,24})\b/g,
      },
    ];

    for (const rule of rules) {
      try {
        let m;
        rule.regex.lastIndex = 0;
        while ((m = rule.regex.exec(text)) !== null) {
          if (rule.category === "project") {
            const codeName = (m[1] || "").toLowerCase();
            if (!KNOWN_PROJECT_WORDS.has(codeName) && !blocklistEnabled) {
              continue;
            }
          }
          addMatch(
            matches,
            m.index,
            m.index + m[0].length,
            m[0],
            rule.prefix,
            rule.label,
            rule.category
          );
        }
      } catch (_err) {
        failedDetections.push(`RULE_ERROR_${rule.prefix}`);
      }
    }

    // Explicit client names (e.g. AcmeCorp, FinBank, TechNova)
    if (clientNames.length > 0) {
      const sortedClients = [...clientNames]
        .map((t) => String(t).trim())
        .filter(Boolean)
        .sort((a, b) => b.length - a.length);
      for (const term of sortedClients) {
        try {
          const rx = new RegExp(`\\b${escapeRegex(term)}\\b`, "gi");
          let m;
          while ((m = rx.exec(text)) !== null) {
            addMatch(
              matches,
              m.index,
              m.index + m[0].length,
              m[0],
              "CLIENT",
              "Client",
              "client"
            );
          }
        } catch (_err) {
          failedDetections.push("CLIENT_TERM_ERROR");
        }
      }
    }

    // Custom company blocklist terms
    if (blocklistEnabled && customTerms.length > 0) {
      const sortedTerms = [...customTerms]
        .map((t) => String(t).trim())
        .filter(Boolean)
        .sort((a, b) => b.length - a.length);
      for (const term of sortedTerms) {
        try {
          const escaped = escapeRegex(term);
          const startsW = /^\w/.test(term);
          const endsW = /\w$/.test(term);
          const rx = new RegExp(
            `${startsW ? "\\b" : ""}${escaped}${endsW ? "\\b" : ""}`,
            "gi"
          );
          let m;
          while ((m = rx.exec(text)) !== null) {
            const isProj = /^project\s+/i.test(term);
            addMatch(
              matches,
              m.index,
              m.index + m[0].length,
              m[0],
              isProj ? "PROJECT" : "CUSTOM",
              isProj ? "Project" : "Custom Term",
              isProj ? "project" : "custom"
            );
          }
        } catch (_err) {
          failedDetections.push("CUSTOM_TERM_ERROR");
        }
      }
    }

    // Context-aware person name detection (cue is case-insensitive; captured name must be Title-Case)
    const personPatterns = [
      /(?:^|[\s,(])(?:[Tt]o|[Ff]or|[Ff]rom|[Ww]ith|[Cc][Cc]|[Cc]ontact|[Aa]sk|[Ee]mail|[Cc]all|[Mm]eet|[Dd]ear|[Hh]i|[Hh]ello|[Cc]andidate|[Aa]pplicant|[Ee]mployee|[Cc]lient\s+[Ll]ead|[Hh]iring\s+[Mm]anager|[Rr]ecipient|[Oo]wner|[Nn]ame)\s*:?\s+([A-Z][a-z]{1,24}(?:\s+[A-Z][a-z]{1,24})?)\b/g,
    ];
    for (const rx of personPatterns) {
      try {
        let m;
        rx.lastIndex = 0;
        while ((m = rx.exec(text)) !== null) {
          const rawCandidate = m[1];
          // Ensure candidate begins with an uppercase letter in the original string
          const idx = m.index + m[0].lastIndexOf(rawCandidate);
          const actual = text.slice(idx, idx + rawCandidate.length);
          const parts = actual.split(/\s+/);
          let picked = actual;
          if (!isValidPersonCandidate(picked) && parts.length > 1) {
            if (isValidPersonCandidate(parts[0])) picked = parts[0];
          }
          if (isValidPersonCandidate(picked)) {
            addMatch(
              matches,
              idx,
              idx + picked.length,
              picked,
              "PERSON",
              "Person",
              "person"
            );
          }
        }
      } catch (_err) {
        failedDetections.push("PERSON_DETECTOR_ERROR");
      }
    }

    matches.sort((a, b) => a.start - b.start);
    return { items: matches, failedDetections };
  }

  /**
   * Tokenise sensitive values in a prompt using context-preserving placeholders.
   * Re-scans the sanitised result to verify zero unmasked items remain.
   */
  function tokenisePrompt(text, options) {
    const opts = options || {};
    const vault = opts.vault && opts.vault.tokenToOriginal instanceof Map
      ? opts.vault
      : createEmptyVault();

    const detection = detectSensitiveItems(text, opts);
    const items = detection.items;

    let sanitisedText = typeof text === "string" ? text : "";
    const replacements = items.map((item) => ({
      ...item,
      token: allocateToken(vault, item),
    }));

    for (let i = replacements.length - 1; i >= 0; i--) {
      const r = replacements[i];
      sanitisedText =
        sanitisedText.slice(0, r.start) +
        r.token +
        sanitisedText.slice(r.end);
    }

    // Re-scan sanitised prompt to verify zero original leaks remain
    const verifyScan = detectSensitiveItems(sanitisedText, opts);
    const unmaskedRemaining = verifyScan.items.length;
    const allFailed = [
      ...new Set([...detection.failedDetections, ...verifyScan.failedDetections]),
    ];

    let sanitisedStatus = "clean";
    if (allFailed.length > 0 || unmaskedRemaining > 0) {
      sanitisedStatus = "warning";
    } else if (replacements.length > 0) {
      sanitisedStatus = "protected";
    }

    const verification = {
      detectedCount: items.length,
      maskedCount: replacements.length,
      unmaskedRemaining,
      sanitisedStatus,
      restorationStatus: replacements.length > 0 ? "pending" : "not_needed",
      failedDetections: allFailed,
      issues: [],
      warnings: [],
    };

    if (allFailed.length > 0) {
      verification.issues.push("DETECTION_STEP_INCOMPLETE");
    }
    if (unmaskedRemaining > 0) {
      verification.issues.push("UNMASKED_VALUES_REMAINING");
    }

    return {
      sanitisedText,
      items: replacements,
      maskedCount: replacements.length,
      detectedCount: items.length,
      unmaskedRemaining,
      vault,
      verification,
    };
  }

  /**
   * Deterministically restore vault tokens in an AI response using a single pass.
   * Safely reports missing, duplicated, unknown, and modified/malformed tokens.
   * Never silently guesses or replaces unrelated text.
   */
  function restoreTokens(aiResponseText, vault, options) {
    const opts = options || {};
    const expectedTokens = Array.isArray(opts.expectedTokens)
      ? opts.expectedTokens
      : vault && vault.tokenToOriginal instanceof Map
      ? [...vault.tokenToOriginal.keys()]
      : [];

    if (typeof aiResponseText !== "string") {
      return {
        restoredText: "",
        restoredCount: 0,
        restoredUnique: [],
        missingTokens: expectedTokens,
        duplicateTokens: [],
        unknownTokens: [],
        malformedTokens: [],
        restorationStatus: "failed",
        safeToUse: false,
        issues: ["INVALID_RESPONSE_TYPE"],
        warnings: [],
      };
    }

    if (!vault || !(vault.tokenToOriginal instanceof Map)) {
      return {
        restoredText: aiResponseText,
        restoredCount: 0,
        restoredUnique: [],
        missingTokens: expectedTokens,
        duplicateTokens: [],
        unknownTokens: [],
        malformedTokens: [],
        restorationStatus: "failed",
        safeToUse: false,
        issues: ["MISSING_LOCAL_VAULT"],
        warnings: [],
      };
    }

    const tokenCounts = new Map();
    const unknownTokens = new Set();
    const malformedTokens = new Set();

    // Detect malformed / modified token-like patterns (e.g. [email_1], [INVOICE-1], [PERSON 1])
    TOKEN_LIKE_REGEX.lastIndex = 0;
    let mLike;
    while ((mLike = TOKEN_LIKE_REGEX.exec(aiResponseText)) !== null) {
      const full = mLike[0];
      const isExactFormat = /^\[[A-Z][A-Z_]*_\d+\]$/.test(full);
      if (!isExactFormat) {
        malformedTokens.add(full);
      }
    }

    // Single-pass atomic restoration of EXACT vault tokens only
    let restoredCount = 0;
    const restoredUnique = new Set();

    const restoredText = aiResponseText.replace(EXACT_TOKEN_REGEX, (match) => {
      if (vault.tokenToOriginal.has(match)) {
        tokenCounts.set(match, (tokenCounts.get(match) || 0) + 1);
        restoredUnique.add(match);
        restoredCount += 1;
        // Return exact original string without regex replacement-pattern interpretation
        return vault.tokenToOriginal.get(match);
      }
      unknownTokens.add(match);
      // Leave unknown token untouched so user sees explicit discrepancy
      return match;
    });

    const duplicateTokens = [];
    for (const [tok, count] of tokenCounts.entries()) {
      if (count > 1) {
        duplicateTokens.push({ token: tok, count });
      }
    }

    const missingTokens = expectedTokens.filter((tok) => !restoredUnique.has(tok));
    const issues = [];
    const warnings = [];

    if (unknownTokens.size > 0) issues.push("UNKNOWN_TOKEN_DETECTED");
    if (malformedTokens.size > 0) issues.push("MODIFIED_OR_MALFORMED_TOKEN");
    if (missingTokens.length > 0) warnings.push("MISSING_EXPECTED_TOKEN");
    if (duplicateTokens.length > 0) warnings.push("DUPLICATED_TOKEN_OCCURRENCE");

    let restorationStatus = "verified";
    if (expectedTokens.length === 0 && restoredCount === 0 && issues.length === 0) {
      restorationStatus = "not_needed";
    } else if (
      issues.length > 0 &&
      restoredCount === 0 &&
      expectedTokens.length > 0
    ) {
      restorationStatus = "failed";
    } else if (issues.length > 0 || warnings.length > 0) {
      restorationStatus = "partial_warning";
    }

    return {
      restoredText,
      restoredCount,
      restoredUnique: [...restoredUnique],
      missingTokens,
      duplicateTokens,
      unknownTokens: [...unknownTokens],
      malformedTokens: [...malformedTokens],
      restorationStatus,
      safeToUse: restorationStatus === "verified" || restorationStatus === "not_needed",
      issues,
      warnings,
    };
  }

  /**
   * Build a privacy-safe verification payload containing ZERO original sensitive values.
   * Safe for local UI status badges, diagnostics, and automated audit checks.
   */
  function buildSafeVerificationLog(verification) {
    const v = verification || {};
    return {
      detectedCount: Number(v.detectedCount) || 0,
      maskedCount: Number(v.maskedCount) || 0,
      unmaskedRemaining: Number(v.unmaskedRemaining) || 0,
      sanitisedStatus: String(v.sanitisedStatus || "unknown"),
      restorationStatus: String(v.restorationStatus || "pending"),
      failedDetections: Array.isArray(v.failedDetections)
        ? [...v.failedDetections]
        : [],
      issues: Array.isArray(v.issues) ? [...v.issues] : [],
      warnings: Array.isArray(v.warnings) ? [...v.warnings] : [],
    };
  }

  /**
   * Prepare a direct-from-AI Gmail send while keeping the AI conversation 100% masked.
   * Restores tokens ONLY into the returned gmailPayload (for local Gmail delivery).
   * Blocks send if recipient email cannot be safely resolved or any token is modified/unknown.
   */
  function prepareGmailSend(aiEmailDraft, vault, options) {
    const opts = options || {};
    const draft = aiEmailDraft && typeof aiEmailDraft === "object" ? aiEmailDraft : {};
    const aiTo = typeof draft.to === "string" ? draft.to : "";
    const aiSubject = typeof draft.subject === "string" ? draft.subject : "";
    const aiBody = typeof draft.body === "string" ? draft.body : "";

    const aiViewPreserved = {
      to: aiTo,
      subject: aiSubject,
      body: aiBody,
    };

    if (!vault || !(vault.tokenToOriginal instanceof Map)) {
      return {
        allowed: false,
        status: "blocked",
        aiViewPreserved,
        gmailPayload: null,
        reasons: ["MISSING_LOCAL_VAULT"],
        unknownTokens: [],
        malformedTokens: [],
        duplicateTokens: [],
        restoredCount: 0,
        aiRemainsMasked: true,
      };
    }

    const rTo = restoreTokens(aiTo, vault, { expectedTokens: [] });
    const rSub = restoreTokens(aiSubject, vault, { expectedTokens: [] });
    const rBody = restoreTokens(aiBody, vault, { expectedTokens: [] });

    const unknownTokens = [
      ...new Set([...rTo.unknownTokens, ...rSub.unknownTokens, ...rBody.unknownTokens]),
    ];
    const malformedTokens = [
      ...new Set([...rTo.malformedTokens, ...rSub.malformedTokens, ...rBody.malformedTokens]),
    ];
    const duplicateTokens = rBody.duplicateTokens || [];

    const resolvedTo = rTo.restoredText.trim();
    const toLooksLikeEmail =
      /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(resolvedTo);
    const hasUnresolvedInTo = /\[[^\]]+\]/.test(resolvedTo);

    const reasons = [];
    if (unknownTokens.length > 0) reasons.push("UNKNOWN_TOKEN_IN_EMAIL");
    if (malformedTokens.length > 0) reasons.push("MODIFIED_TOKEN_IN_EMAIL");
    if (!toLooksLikeEmail || hasUnresolvedInTo) {
      reasons.push("INVALID_OR_UNRESOLVED_RECIPIENT");
    }
    if (opts.requireBodyUnresolvedCheck !== false) {
      const residualExact = /\[[A-Z][A-Z_]*_\d+\]/.test(
        `${rSub.restoredText} ${rBody.restoredText}`
      );
      if (residualExact && unknownTokens.length === 0) {
        reasons.push("UNRESOLVED_TOKEN_IN_BODY");
      }
    }

    const allowed = reasons.length === 0;
    let status = "blocked";
    if (allowed) {
      status = duplicateTokens.length > 0 ? "warning_review" : "ready";
    }

    return {
      allowed,
      status,
      aiViewPreserved,
      gmailPayload: allowed
        ? {
            to: resolvedTo,
            subject: rSub.restoredText,
            body: rBody.restoredText,
          }
        : null,
      reasons,
      unknownTokens,
      malformedTokens,
      duplicateTokens,
      restoredCount: rTo.restoredCount + rSub.restoredCount + rBody.restoredCount,
      aiRemainsMasked: true,
    };
  }

  /* ==========================================================================
     Unified Platform Engine Extensions
     Shared classification, risk scoring, policy enforcement, privacy-safe
     security event processing, and incident report export across all 4 pillars.
     ========================================================================== */

  const CLASSIFICATION_CATEGORIES = [
    {
      id: "pii",
      label: "Personally Identifiable Information",
      shortLabel: "PII",
      description: "Names, emails, phone numbers, and government IDs (SSN).",
      defaultSeverity: "high",
      defaultAction: "mask",
      ruleCategories: ["person", "email", "phone", "ssn"],
    },
    {
      id: "financial",
      label: "Financial Information",
      shortLabel: "Financial",
      description: "Currency amounts, invoices, and payment card numbers.",
      defaultSeverity: "high",
      defaultAction: "mask",
      ruleCategories: ["amount", "invoice", "card"],
    },
    {
      id: "api_credentials",
      label: "API Keys & Credentials",
      shortLabel: "API Keys",
      description: "Provider API keys, bearer tokens, and cloud access secrets.",
      defaultSeverity: "critical",
      defaultAction: "mask",
      ruleCategories: ["api_key"],
    },
    {
      id: "source_secrets",
      label: "Source Code Secrets",
      shortLabel: "Code Secrets",
      description: "Database connection URIs, env passwords, storage buckets, and org scopes.",
      defaultSeverity: "critical",
      defaultAction: "mask",
      ruleCategories: ["db_credential", "bucket", "org_scope"],
    },
    {
      id: "customer_info",
      label: "Customer Information",
      shortLabel: "Customer Data",
      description: "Explicit client organisation names and customer identifiers.",
      defaultSeverity: "high",
      defaultAction: "mask",
      ruleCategories: ["client"],
    },
    {
      id: "employee_info",
      label: "Employee Information",
      shortLabel: "Employee Data",
      description: "Staff records, HR compensation notes, and internal personnel references.",
      defaultSeverity: "medium",
      defaultAction: "warn",
      ruleCategories: ["employee"],
    },
    {
      id: "confidential_business",
      label: "Confidential Business Information",
      shortLabel: "Confidential",
      description: "Internal project codenames, M&A initiatives, and strategy identifiers.",
      defaultSeverity: "high",
      defaultAction: "mask",
      ruleCategories: ["project"],
    },
    {
      id: "custom",
      label: "Custom Company-Defined Information",
      shortLabel: "Custom Policy",
      description: "Admin-defined blocklist terms, trademarks, and proprietary phrases.",
      defaultSeverity: "medium",
      defaultAction: "mask",
      ruleCategories: ["custom"],
    },
  ];

  const VALID_ACTIONS = new Set(["detect", "warn", "mask", "block"]);
  const ACTION_RANK = { allow: 0, detect: 1, warn: 2, mask: 3, block: 4 };
  const SEVERITY_WEIGHT = { low: 12, medium: 22, high: 34, critical: 50 };

  function createDefaultPolicy(version) {
    const categories = {};
    for (const cat of CLASSIFICATION_CATEGORIES) {
      categories[cat.id] = {
        enabled: true,
        action: cat.defaultAction,
        severity: cat.defaultSeverity,
      };
    }
    return {
      version: version || "v1.0",
      updatedAt: new Date().toISOString(),
      updatedBy: "admin@yourcompany.com",
      workflows: {
        prompt: true,
        code: true,
        document: true,
        gmail_bridge: true,
      },
      categories,
    };
  }

  function mapRuleToUnifiedCategory(ruleCategory) {
    if (!ruleCategory) return "custom";
    for (const cat of CLASSIFICATION_CATEGORIES) {
      if (cat.ruleCategories.includes(ruleCategory)) return cat.id;
    }
    return "custom";
  }

  function getCategoryMeta(catId) {
    return (
      CLASSIFICATION_CATEGORIES.find((c) => c.id === catId) ||
      CLASSIFICATION_CATEGORIES[CLASSIFICATION_CATEGORIES.length - 1]
    );
  }

  function riskLevelFromScore(score) {
    if (score >= 75) return "critical";
    if (score >= 45) return "high";
    if (score >= 20) return "medium";
    return "low";
  }

  /**
   * Classify detected items against the unified policy taxonomy and compute a 0-100 risk score.
   * Never includes raw matched text in summary buckets.
   */
  function classifyDetections(items, policy) {
    const pol = policy && policy.categories ? policy : createDefaultPolicy();
    const list = Array.isArray(items) ? items : [];
    const byCategory = {};
    let highestAction = "allow";
    let rawScore = 0;

    const classifiedItems = list.map((item) => {
      const unifiedCategory = mapRuleToUnifiedCategory(item.category);
      const catMeta = getCategoryMeta(unifiedCategory);
      const rule = (pol.categories && pol.categories[unifiedCategory]) || {
        enabled: true,
        action: catMeta.defaultAction,
        severity: catMeta.defaultSeverity,
      };
      const enabled = rule.enabled !== false;
      const action = enabled && VALID_ACTIONS.has(rule.action) ? rule.action : "allow";
      const severity = enabled ? rule.severity || catMeta.defaultSeverity : "low";

      if (enabled) {
        rawScore += SEVERITY_WEIGHT[severity] || 20;
        if (ACTION_RANK[action] > ACTION_RANK[highestAction]) {
          highestAction = action;
        }
        if (!byCategory[unifiedCategory]) {
          byCategory[unifiedCategory] = {
            id: unifiedCategory,
            label: catMeta.shortLabel,
            count: 0,
            action,
            severity,
          };
        }
        byCategory[unifiedCategory].count += 1;
      }

      return {
        ...item,
        unifiedCategory,
        categoryLabel: catMeta.shortLabel,
        policyEnabled: enabled,
        policyAction: action,
        severity,
      };
    });

    const riskScore = list.length === 0 ? 0 : Math.min(100, rawScore);
    return {
      classifiedItems,
      summary: Object.values(byCategory),
      riskScore,
      riskLevel: riskLevelFromScore(riskScore),
      enforcedAction: highestAction,
    };
  }

  /**
   * Evaluate a prompt, source code snippet, or document text using ONE shared policy engine.
   * Supports actions: detect, warn, mask (reversible tokenisation), and block.
   */
  function evaluatePolicy(text, options) {
    const opts = options || {};
    const workflow = ["prompt", "code", "document", "gmail_bridge"].includes(opts.workflow)
      ? opts.workflow
      : "prompt";
    const policy = opts.policy && opts.policy.categories ? opts.policy : createDefaultPolicy();
    const vault =
      opts.vault && opts.vault.tokenToOriginal instanceof Map
        ? opts.vault
        : createEmptyVault();

    const detection = detectSensitiveItems(text, opts);
    const classification = classifyDetections(detection.items, policy);
    const activeItems = classification.classifiedItems.filter((x) => x.policyEnabled);

    const blockedItems = activeItems.filter((x) => x.policyAction === "block");
    const maskItems = activeItems.filter((x) => x.policyAction === "mask");
    const warnItems = activeItems.filter((x) => x.policyAction === "warn");
    const detectOnlyItems = activeItems.filter((x) => x.policyAction === "detect");

    let blocked = false;
    let sanitisedText = typeof text === "string" ? text : "";
    let replacedItems = [];
    let unmaskedRemaining = 0;

    if (blockedItems.length > 0) {
      blocked = true;
      sanitisedText = null;
    } else if (maskItems.length > 0) {
      // Mask only categories whose policy action is "mask"
      const toReplace = maskItems
        .map((item) => ({
          ...item,
          token: allocateToken(vault, item),
        }))
        .sort((a, b) => a.start - b.start);

      for (let i = toReplace.length - 1; i >= 0; i--) {
        const r = toReplace[i];
        sanitisedText =
          sanitisedText.slice(0, r.start) + r.token + sanitisedText.slice(r.end);
      }
      replacedItems = toReplace;

      const verifyScan = detectSensitiveItems(sanitisedText, opts);
      const remainingClassified = classifyDetections(verifyScan.items, policy);
      unmaskedRemaining = remainingClassified.classifiedItems.filter(
        (x) => x.policyEnabled && x.policyAction === "mask"
      ).length;
    }

    const enforcedAction = blocked
      ? "block"
      : maskItems.length > 0
      ? "mask"
      : warnItems.length > 0
      ? "warn"
      : detectOnlyItems.length > 0
      ? "detect"
      : "allow";

    let sanitisedStatus = "clean";
    if (blocked) {
      sanitisedStatus = "blocked";
    } else if (detection.failedDetections.length > 0 || unmaskedRemaining > 0) {
      sanitisedStatus = "warning";
    } else if (maskItems.length > 0 && warnItems.length === 0 && detectOnlyItems.length === 0) {
      sanitisedStatus = "protected";
    } else if (warnItems.length > 0 || detectOnlyItems.length > 0) {
      sanitisedStatus = "flagged";
    }

    const verification = {
      detectedCount: activeItems.length,
      maskedCount: replacedItems.length,
      warnedCount: warnItems.length,
      detectOnlyCount: detectOnlyItems.length,
      blockedCount: blockedItems.length,
      unmaskedRemaining,
      sanitisedStatus,
      restorationStatus: replacedItems.length > 0 ? "pending" : "not_needed",
      failedDetections: [...detection.failedDetections],
      issues: [],
      warnings: [],
    };

    if (blocked) verification.issues.push("POLICY_BLOCKED_CATEGORY");
    if (detection.failedDetections.length > 0) verification.issues.push("DETECTION_STEP_INCOMPLETE");
    if (unmaskedRemaining > 0) verification.issues.push("UNMASKED_VALUES_REMAINING");
    if (warnItems.length > 0) verification.warnings.push("POLICY_WARN_ONLY_ITEMS");

    return {
      workflow,
      policyVersion: policy.version || "v1.0",
      blocked,
      enforcedAction,
      riskScore: classification.riskScore,
      riskLevel: classification.riskLevel,
      categories: classification.summary,
      items: activeItems,
      replacedItems,
      maskedCount: replacedItems.length,
      detectedCount: activeItems.length,
      blockedCount: blockedItems.length,
      warnedCount: warnItems.length,
      sanitisedText,
      unmaskedRemaining,
      vault,
      verification,
    };
  }

  /**
   * Build a strictly privacy-safe security event record.
   * Explicitly forbids storing original sensitive prompts, secrets, emails, or values.
   */
  function createSecurityEvent(meta) {
    const m = meta || {};
    const now = m.timestamp || new Date().toISOString();
    const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
    const categories = Array.isArray(m.categories)
      ? m.categories.map((c) => (typeof c === "string" ? c : c.label || c.id)).filter(Boolean)
      : [];
    const allowedActions = new Set(["allow", "detect", "warn", "mask", "block", "restore_failed", "gmail_sent_masked", "gmail_blocked"]);
    const action = allowedActions.has(m.action) ? m.action : "detect";
    const riskScore = Math.max(0, Math.min(100, Number(m.riskScore) || 0));
    const allowedRisk = new Set(["low", "medium", "high", "critical"]);
    const riskLevel = allowedRisk.has(m.riskLevel) ? m.riskLevel : riskLevelFromScore(riskScore);

    return {
      id: m.id || `EVT-${now.slice(0, 10).replace(/-/g, "")}-${rand}`,
      timestamp: now,
      workflow: String(m.workflow || "prompt"),
      app: String(m.app || "ChatGPT"),
      actorRole: m.actorRole === "admin" ? "admin" : "employee",
      team: String(m.team || "General"),
      categories: [...new Set(categories)].slice(0, 8),
      findingCount: Math.max(0, Number(m.findingCount) || 0),
      maskedCount: Math.max(0, Number(m.maskedCount) || 0),
      action,
      riskScore,
      riskLevel,
      policyVersion: String(m.policyVersion || "v1.0"),
      status: String(m.status || "recorded"),
      source: m.source === "sample" ? "sample" : "local_session",
      note: String(m.note || "Metadata only — zero original sensitive values stored.")
        .slice(0, 140),
    };
  }

  function escapeCsvCell(val) {
    let s = String(val == null ? "" : val);
    // Guard against spreadsheet formula injection
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  /**
   * Export privacy-safe incident report as JSON or CSV string.
   * Ensures every exported row passes through createSecurityEvent() sanitization.
   */
  function exportIncidentReport(events, format) {
    const safeEvents = (Array.isArray(events) ? events : []).map((ev) =>
      createSecurityEvent(ev)
    );
    if (String(format).toLowerCase() === "csv") {
      const headers = [
        "event_id",
        "timestamp",
        "workflow",
        "ai_application",
        "team",
        "actor_role",
        "categories",
        "finding_count",
        "masked_count",
        "action_taken",
        "risk_score",
        "risk_level",
        "policy_version",
        "source",
        "metadata_note",
      ];
      const rows = [headers.join(",")];
      for (const e of safeEvents) {
        rows.push(
          [
            e.id,
            e.timestamp,
            e.workflow,
            e.app,
            e.team,
            e.actorRole,
            e.categories.join("; "),
            e.findingCount,
            e.maskedCount,
            e.action,
            e.riskScore,
            e.riskLevel,
            e.policyVersion,
            e.source,
            e.note,
          ]
            .map(escapeCsvCell)
            .join(",")
        );
      }
      return rows.join("\n");
    }

    return JSON.stringify(
      {
        reportType: "zero-leak-privacy-safe-incident-report",
        generatedAt: new Date().toISOString(),
        containsOriginalSensitiveData: false,
        totalEvents: safeEvents.length,
        events: safeEvents,
      },
      null,
      2
    );
  }

  return {
    CLASSIFICATION_CATEGORIES,
    createDefaultPolicy,
    createEmptyVault,
    clearVault,
    detectSensitiveItems,
    classifyDetections,
    evaluatePolicy,
    tokenisePrompt,
    restoreTokens,
    prepareGmailSend,
    createSecurityEvent,
    exportIncidentReport,
    buildSafeVerificationLog,
  };
});
