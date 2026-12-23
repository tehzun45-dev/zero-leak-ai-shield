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

  return {
    createEmptyVault,
    clearVault,
    detectSensitiveItems,
    tokenisePrompt,
    restoreTokens,
    buildSafeVerificationLog,
  };
});
