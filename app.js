/* ==========================================================================
   Zero-Leak AI Shield — 3-Panel Interactive Demo Controller
   Powered by the local, unit-tested ZeroLeakPrivacyEngine (privacy-engine.js).
   All processing executes in browser memory with zero network transmission.
   ========================================================================== */

(function () {
  "use strict";

  const Engine = window.ZeroLeakPrivacyEngine;

  const DEMO_SCENARIOS = {
    rahul: {
      prompt:
        "Send an email to Rahul at rahul@company.com about invoice INV-1025 worth $45,000.",
      clientNames: [],
      buildSimReply(sanitised, vault) {
        if (
          vault.tokenToOriginal.has("[PERSON_1]") &&
          vault.tokenToOriginal.has("[INVOICE_1]") &&
          vault.tokenToOriginal.has("[AMOUNT_1]")
        ) {
          return "Dear [PERSON_1], your invoice [INVOICE_1] for [AMOUNT_1] is being processed. Confirmation will be sent to [EMAIL_1].";
        }
        const toks = [...vault.tokenToOriginal.keys()];
        return toks.length
          ? `Processed your request safely using placeholders: ${toks.join(", ")}.`
          : "Prompt received cleanly. No sensitive tokens required masking.";
      },
    },
    saas: {
      prompt:
        "Draft a support reply to Priya Sharma at priya.sharma@acmecorp.com regarding billing invoice INV-8842 for $12,400 and phone +1-415-555-0192.",
      clientNames: ["AcmeCorp"],
      buildSimReply(_sanitised, vault) {
        const toks = [...vault.tokenToOriginal.keys()];
        return `Hi ${vault.tokenToOriginal.has("[PERSON_1]") ? "[PERSON_1]" : "there"}, thanks for contacting support regarding ${
          vault.tokenToOriginal.has("[INVOICE_1]") ? "[INVOICE_1]" : "your invoice"
        } (${vault.tokenToOriginal.has("[AMOUNT_1]") ? "[AMOUNT_1]" : "the balance"}). We will send the receipt to ${
          vault.tokenToOriginal.has("[EMAIL_1]") ? "[EMAIL_1]" : "your email"
        } and follow up on ${
          vault.tokenToOriginal.has("[PHONE_1]") ? "[PHONE_1]" : "your phone"
        }. (${toks.length} tokens preserved without exposing real customer data.)`;
      },
    },
    dev: {
      prompt:
        "Debug AcmeCorp Project Apollo service connecting to postgres://admin:s3cr3t@db.acme.internal:5432/prod with key sk-proj-98a7f6d5s4a3f2g1h0j9k8l7 and bucket s3://acme-client-logs.",
      clientNames: ["AcmeCorp"],
      buildSimReply(_sanitised, vault) {
        const keyTok = vault.tokenToOriginal.has("[API_KEY_1]") ? "[API_KEY_1]" : "[API_KEY]";
        const dbTok = vault.tokenToOriginal.has("[DB_CRED_1]") ? "[DB_CRED_1]" : "[DB_CRED]";
        const projTok = vault.tokenToOriginal.has("[PROJECT_1]") ? "[PROJECT_1]" : "your project";
        const bktTok = vault.tokenToOriginal.has("[BUCKET_1]") ? "[BUCKET_1]" : "your bucket";
        return `For ${projTok}, move ${keyTok} into environment variables, enable TLS pooling on ${dbTok}, and restrict IAM read permissions on ${bktTok}.`;
      },
    },
    recruit: {
      prompt:
        "Summarise candidate Anita Verma, email anita.verma@example.org, phone +91-98765-43210, expected salary ₹18,50,000 for hiring client AcmeCorp.",
      clientNames: ["AcmeCorp"],
      buildSimReply(_sanitised, vault) {
        const p = vault.tokenToOriginal.has("[PERSON_1]") ? "[PERSON_1]" : "the candidate";
        const e = vault.tokenToOriginal.has("[EMAIL_1]") ? "[EMAIL_1]" : "their email";
        const ph = vault.tokenToOriginal.has("[PHONE_1]") ? "[PHONE_1]" : "their phone";
        const amt = vault.tokenToOriginal.has("[AMOUNT_1]") ? "[AMOUNT_1]" : "expected compensation";
        const cl = vault.tokenToOriginal.has("[CLIENT_1]") ? "[CLIENT_1]" : "the hiring client";
        return `Candidate Brief for ${cl}: ${p} meets the technical shortlist criteria. Expected compensation is ${amt}. Reach out via ${e} or ${ph} to book Round 1.`;
      },
    },
  };

  const state = {
    activeAI: "ChatGPT",
    activeScenario: "rahul",
    blocklistEnabled: true,
    blocklistTerms: ["Project Apollo"],
    clientNames: ["AcmeCorp"],
    vault: Engine ? Engine.createEmptyVault() : null,
    sanitisedText: "",
    lastDetection: { items: [], failedDetections: [] },
    lastTokenisation: null,
    lastRawAiReply: "",
    lastRestoration: null,
    showingRawAi: false,
    annualBilling: true,
    toastTimer: null,
  };

  // DOM helpers
  const demoOriginalInput = document.getElementById("demoOriginalInput");
  const p1DetectBadge = document.getElementById("p1DetectBadge");
  const p1HighlightBox = document.getElementById("p1HighlightBox");
  const p2StatusBadge = document.getElementById("p2StatusBadge");
  const p2SanitisedBox = document.getElementById("p2SanitisedBox");
  const p3StatusBadge = document.getElementById("p3StatusBadge");
  const p3RestoredBox = document.getElementById("p3RestoredBox");
  const verDetected = document.getElementById("verDetected");
  const verMasked = document.getElementById("verMasked");
  const verSanitised = document.getElementById("verSanitised");
  const verRestoration = document.getElementById("verRestoration");
  const verErrors = document.getElementById("verErrors");
  const verAlertBox = document.getElementById("verAlertBox");
  const vaultList = document.getElementById("vaultList");
  const blocklistToggle = document.getElementById("blocklistToggle");
  const blocklistControls = document.getElementById("blocklistControls");
  const blocklistForm = document.getElementById("blocklistForm");
  const blocklistInput = document.getElementById("blocklistInput");
  const blocklistTags = document.getElementById("blocklistTags");
  const simToast = document.getElementById("simToast");

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(message) {
    if (!simToast) return;
    simToast.textContent = message;
    simToast.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      simToast.classList.remove("show");
    }, 2800);
  }

  function pulseBox(el) {
    if (!el) return;
    el.classList.add("animating");
    setTimeout(() => el.classList.remove("animating"), 190);
  }

  function setVerStat(el, value, tone) {
    if (!el) return;
    el.className = "ver-stat" + (tone ? ` ${tone}` : "");
    const strong = el.querySelector("strong");
    if (strong) strong.textContent = value;
  }

  function renderHighlightedOriginal(text, items) {
    if (!p1HighlightBox) return;
    if (!text) {
      p1HighlightBox.innerHTML =
        '<span style="color:var(--gray-500)">Detected sensitive values will highlight here locally as you type.</span>';
      return;
    }
    if (!items || items.length === 0) {
      p1HighlightBox.innerHTML = escapeHtml(text);
      return;
    }
    let out = "";
    let cursor = 0;
    for (const item of items) {
      out += escapeHtml(text.slice(cursor, item.start));
      out += `<span class="demo-hl-detect" title="${escapeHtml(item.label)}">${escapeHtml(
        text.slice(item.start, item.end)
      )}</span>`;
      cursor = item.end;
    }
    out += escapeHtml(text.slice(cursor));
    p1HighlightBox.innerHTML = out.replace(/\n/g, "<br>");
  }

  function renderSanitisedHtml(text) {
    return escapeHtml(text)
      .replace(
        /(\[[A-Z][A-Z_]*_\d+\])/g,
        '<span class="inline-token">$1</span>'
      )
      .replace(/\n/g, "<br>");
  }

  function renderRestoredHtml(text, restoration) {
    if (state.showingRawAi) {
      return renderSanitisedHtml(state.lastRawAiReply).replace(
        /(\[[a-z][a-z_-]*[-_ ]\d+\]|\[[A-Z]+-\d+\])/g,
        '<span class="demo-tok-err">$1</span>'
      );
    }
    let out = escapeHtml(text);
    // Highlight untouched unknown/malformed tokens in amber warning style
    const flagged = [
      ...(restoration.unknownTokens || []),
      ...(restoration.malformedTokens || []),
    ];
    for (const bad of flagged) {
      out = out
        .split(escapeHtml(bad))
        .join(`<span class="demo-tok-err" title="Unresolved or modified token">${escapeHtml(bad)}</span>`);
    }
    // Highlight restored original values in crisp blue
    if (state.vault && state.vault.tokenToOriginal) {
      const vals = [...state.vault.tokenToOriginal.values()].sort(
        (a, b) => b.length - a.length
      );
      for (const val of vals) {
        if (!val) continue;
        // Skip very short accidental substrings
        if (val.length < 2) continue;
        const escVal = escapeHtml(val);
        // Only highlight values whose token actually restored in this reply
        const restoredHere = restoration.restoredUnique.some(
          (tok) => state.vault.tokenToOriginal.get(tok) === val
        );
        if (restoredHere) {
          out = out
            .split(escVal)
            .join(`<span class="inline-restored">${escVal}</span>`);
        }
      }
    }
    return out.replace(/\n/g, "<br>");
  }

  function renderVault() {
    if (!vaultList) return;
    if (!state.vault || state.vault.tokenToOriginal.size === 0) {
      vaultList.innerHTML =
        '<div class="vault-empty">Tokenise a prompt to inspect the ephemeral mapping table.</div>';
      return;
    }
    const rows = [];
    for (const [token, original] of state.vault.tokenToOriginal.entries()) {
      rows.push(
        `<div class="vault-row">
          <span class="vault-token">${escapeHtml(token)}</span>
          <span class="vault-arrow">↔</span>
          <span class="vault-original" title="${escapeHtml(original)}">${escapeHtml(original)}</span>
        </div>`
      );
    }
    vaultList.innerHTML = rows.join("");
  }

  function renderVerificationBar() {
    const det = state.lastDetection;
    const tok = state.lastTokenisation;
    const rest = state.lastRestoration;

    const detectedCount = tok ? tok.detectedCount : det.items.length;
    const maskedCount = tok ? tok.maskedCount : 0;
    const failCount =
      (det.failedDetections ? det.failedDetections.length : 0) +
      (tok && tok.verification.failedDetections
        ? tok.verification.failedDetections.length
        : 0) +
      (rest
        ? (rest.unknownTokens ? rest.unknownTokens.length : 0) +
          (rest.malformedTokens ? rest.malformedTokens.length : 0) +
          (rest.missingTokens ? rest.missingTokens.length : 0) +
          (rest.duplicateTokens ? rest.duplicateTokens.length : 0)
        : 0);

    setVerStat(verDetected, String(detectedCount), detectedCount > 0 ? "ok" : "");
    setVerStat(
      verMasked,
      tok ? `${maskedCount} / ${detectedCount}` : "0",
      tok && tok.unmaskedRemaining === 0 && maskedCount === detectedCount && detectedCount > 0
        ? "ok"
        : tok && tok.unmaskedRemaining > 0
        ? "fail"
        : ""
    );

    if (!tok) {
      setVerStat(verSanitised, "Pending", "");
    } else if (tok.verification.sanitisedStatus === "protected") {
      setVerStat(verSanitised, "Sanitised (0 leaks)", "ok");
    } else if (tok.verification.sanitisedStatus === "clean") {
      setVerStat(verSanitised, "Clean (no PII)", "ok");
    } else {
      setVerStat(verSanitised, "Check Required", "fail");
    }

    if (!rest) {
      setVerStat(verRestoration, "Pending", "");
    } else if (rest.restorationStatus === "verified") {
      setVerStat(verRestoration, "Verified", "ok");
    } else if (rest.restorationStatus === "not_needed") {
      setVerStat(verRestoration, "Not Needed", "ok");
    } else if (rest.restorationStatus === "partial_warning") {
      setVerStat(verRestoration, "Partial Warning", "warn");
    } else {
      setVerStat(verRestoration, "Failed (Safe Hold)", "fail");
    }

    setVerStat(
      verErrors,
      String(failCount),
      failCount === 0 ? "ok" : rest && rest.restorationStatus === "failed" ? "fail" : "warn"
    );

    // Explicit alert message — never claim complete protection when any issue exists
    if (!verAlertBox) return;
    if (rest && (rest.issues.length > 0 || rest.warnings.length > 0)) {
      const notes = [];
      if (rest.missingTokens.length > 0) {
        notes.push(
          `<strong>Missing expected tokens:</strong> ${escapeHtml(
            rest.missingTokens.join(", ")
          )} (not guessed or silently inserted).`
        );
      }
      if (rest.duplicateTokens.length > 0) {
        notes.push(
          `<strong>Duplicated tokens:</strong> ${escapeHtml(
            rest.duplicateTokens.map((d) => `${d.token} (×${d.count})`).join(", ")
          )} — verify context before sending.`
        );
      }
      if (rest.malformedTokens.length > 0) {
        notes.push(
          `<strong>Modified/malformed tokens left untouched:</strong> ${escapeHtml(
            rest.malformedTokens.join(", ")
          )}.`
        );
      }
      if (rest.unknownTokens.length > 0) {
        notes.push(
          `<strong>Unknown tokens not in local vault:</strong> ${escapeHtml(
            rest.unknownTokens.join(", ")
          )}.`
        );
      }
      const isFail = rest.restorationStatus === "failed";
      verAlertBox.className = `ver-alert-box show ${isFail ? "fail" : "warn"}`;
      verAlertBox.innerHTML = `${
        isFail ? "Restoration Stopped Safely — " : "Verification Warning — "
      }${notes.join(" ")}`;
    } else if (tok && tok.unmaskedRemaining > 0) {
      verAlertBox.className = "ver-alert-box show fail";
      verAlertBox.textContent =
        "Verification failed: sensitive values remain unmasked in the sanitised prompt. Do not submit until resolved.";
    } else {
      verAlertBox.className = "ver-alert-box";
      verAlertBox.textContent = "";
    }
  }

  function scanOriginalLive() {
    if (!Engine || !demoOriginalInput) return;
    const text = demoOriginalInput.value;
    const detection = Engine.detectSensitiveItems(text, {
      customTerms: state.blocklistTerms,
      blocklistEnabled: state.blocklistEnabled,
      clientNames: state.clientNames,
    });
    state.lastDetection = detection;
    state.lastTokenisation = null;
    state.lastRestoration = null;
    state.lastRawAiReply = "";
    state.sanitisedText = "";
    state.showingRawAi = false;

    if (p1DetectBadge) {
      const n = detection.items.length;
      p1DetectBadge.textContent = `${n} detected`;
      p1DetectBadge.className = n > 0 ? "risk-pill risk-high" : "risk-pill risk-low";
    }
    if (p2StatusBadge) {
      p2StatusBadge.textContent = "Pending";
      p2StatusBadge.className = "reply-pane-badge safe";
    }
    if (p2SanitisedBox) {
      p2SanitisedBox.innerHTML =
        'Click <strong>Tokenise Locally</strong> to generate the sanitised prompt.';
    }
    if (p3StatusBadge) {
      p3StatusBadge.textContent = "Simulated";
      p3StatusBadge.className = "reply-pane-badge local";
    }
    if (p3RestoredBox) {
      p3RestoredBox.innerHTML =
        "Simulated AI response and deterministic local restoration will appear here.";
    }
    const gmailWrap = document.getElementById("gmailResultWrap");
    if (gmailWrap) {
      gmailWrap.className = "gmail-result-wrap";
      gmailWrap.innerHTML = "";
    }

    renderHighlightedOriginal(text, detection.items);
    renderVerificationBar();
  }

  function runTokenise() {
    if (!Engine || !demoOriginalInput) return;
    Engine.clearVault(state.vault);
    const res = Engine.tokenisePrompt(demoOriginalInput.value, {
      vault: state.vault,
      customTerms: state.blocklistTerms,
      blocklistEnabled: state.blocklistEnabled,
      clientNames: state.clientNames,
    });
    state.lastTokenisation = res;
    state.sanitisedText = res.sanitisedText;
    state.lastRestoration = null;
    state.lastRawAiReply = "";

    pulseBox(p2SanitisedBox);
    if (p2SanitisedBox) {
      p2SanitisedBox.innerHTML = res.sanitisedText
        ? renderSanitisedHtml(res.sanitisedText)
        : '<span style="color:var(--gray-500)">Prompt is empty.</span>';
    }
    if (p2StatusBadge) {
      p2StatusBadge.textContent =
        res.unmaskedRemaining === 0
          ? res.maskedCount > 0
            ? "0 Originals Sent"
            : "Clean"
          : "Warning";
      p2StatusBadge.className =
        res.unmaskedRemaining === 0 ? "reply-pane-badge safe" : "demo-tok-err";
    }
    renderVault();
    renderVerificationBar();

    if (window.ZeroLeakConsole && res.detectedCount > 0 && Engine.classifyDetections) {
      const cls = Engine.classifyDetections(res.items, window.ZeroLeakConsole.getPolicy());
      window.ZeroLeakConsole.recordEvent({
        workflow: "prompt",
        app: state.activeAI,
        actorRole: window.ZeroLeakConsole.getRoleMode(),
        team: "Sales & Success",
        categories: cls.summary.map((c) => c.label),
        findingCount: res.detectedCount,
        maskedCount: res.maskedCount,
        action: cls.enforcedAction === "block" ? "block" : "mask",
        riskScore: cls.riskScore,
        riskLevel: cls.riskLevel,
        status: res.verification.sanitisedStatus,
        note: "Interactive 3-panel demo — originals kept in RAM only.",
      });
    }
  }

  function runSimulatedAiAndRestore(mode) {
    if (!Engine || !demoOriginalInput) return;
    if (!state.lastTokenisation) {
      runTokenise();
    }
    const scenario = DEMO_SCENARIOS[state.activeScenario] || DEMO_SCENARIOS.rahul;
    let rawReply = scenario.buildSimReply(state.sanitisedText, state.vault);

    // Optional safe failure mode demonstrations
    const keys = [...state.vault.tokenToOriginal.keys()];
    if (mode === "missing" && keys.length > 0) {
      rawReply = `Dear ${keys[0]}, your request is being processed. (Other expected tokens omitted by AI.)`;
    } else if (mode === "duplicate" && keys.length > 0) {
      const dupTok =
        keys.find((k) => k.startsWith("[AMOUNT_")) ||
        keys.find((k) => k.startsWith("[INVOICE_")) ||
        keys[0];
      rawReply = `Confirmed ${dupTok} — repeating ${dupTok} twice in the reply summary.`;
    } else if (mode === "modified") {
      rawReply = `Processed for [person_1] regarding [INVOICE-1] and unknown token [PERSON_99].`;
    }

    state.lastRawAiReply = rawReply;
    const expected = [...state.vault.tokenToOriginal.keys()];
    const restored = Engine.restoreTokens(rawReply, state.vault, {
      expectedTokens: expected,
    });
    state.lastRestoration = restored;
    state.showingRawAi = false;

    const toggleBtn = document.getElementById("simToggleRawBtn");
    if (toggleBtn) toggleBtn.textContent = "View Raw AI";

    pulseBox(p3RestoredBox);
    if (p3RestoredBox) {
      p3RestoredBox.innerHTML = renderRestoredHtml(restored.restoredText, restored);
    }
    if (p3StatusBadge) {
      if (restored.restorationStatus === "verified") {
        p3StatusBadge.textContent = "Verified Locally";
        p3StatusBadge.className = "reply-pane-badge safe";
      } else if (restored.restorationStatus === "partial_warning") {
        p3StatusBadge.textContent = "Warning";
        p3StatusBadge.className = "demo-tok-err";
      } else if (restored.restorationStatus === "failed") {
        p3StatusBadge.textContent = "Failed Safely";
        p3StatusBadge.className = "risk-pill risk-high";
      } else {
        p3StatusBadge.textContent = "Simulated";
        p3StatusBadge.className = "reply-pane-badge local";
      }
    }

    renderVerificationBar();
  }

  function loadScenario(key, autoRun) {
    const sc = DEMO_SCENARIOS[key];
    if (!sc || !demoOriginalInput) return;
    state.activeScenario = key;
    state.clientNames = [...sc.clientNames];
    demoOriginalInput.value = sc.prompt;
    document.querySelectorAll("[data-demo-sample]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.demoSample === key);
    });
    scanOriginalLive();
    if (autoRun) {
      runTokenise();
      runSimulatedAiAndRestore("normal");
    }
  }

  // Wire 3-Panel Demo Events
  if (demoOriginalInput) {
    demoOriginalInput.addEventListener("input", scanOriginalLive);
  }
  const demoTokeniseBtn = document.getElementById("demoTokeniseBtn");
  if (demoTokeniseBtn) {
    demoTokeniseBtn.addEventListener("click", () => {
      runTokenise();
      showToast("Tokenised locally in browser RAM.");
    });
  }
  const demoSendSimBtn = document.getElementById("demoSendSimBtn");
  if (demoSendSimBtn) {
    demoSendSimBtn.addEventListener("click", () => {
      runSimulatedAiAndRestore("normal");
      showToast(`Simulated ${state.activeAI} reply restored locally.`);
    });
  }
  const simMissingBtn = document.getElementById("simMissingBtn");
  if (simMissingBtn) {
    simMissingBtn.addEventListener("click", () => runSimulatedAiAndRestore("missing"));
  }
  const simDupBtn = document.getElementById("simDupBtn");
  if (simDupBtn) {
    simDupBtn.addEventListener("click", () => runSimulatedAiAndRestore("duplicate"));
  }
  const simModBtn = document.getElementById("simModBtn");
  if (simModBtn) {
    simModBtn.addEventListener("click", () => runSimulatedAiAndRestore("modified"));
  }
  const simToggleRawBtn = document.getElementById("simToggleRawBtn");
  if (simToggleRawBtn) {
    simToggleRawBtn.addEventListener("click", () => {
      if (!state.lastRestoration) return;
      state.showingRawAi = !state.showingRawAi;
      simToggleRawBtn.textContent = state.showingRawAi
        ? "View Restored"
        : "View Raw AI";
      p3RestoredBox.innerHTML = renderRestoredHtml(
        state.lastRestoration.restoredText,
        state.lastRestoration
      );
    });
  }
  const demoCopySanBtn = document.getElementById("demoCopySanBtn");
  if (demoCopySanBtn) {
    demoCopySanBtn.addEventListener("click", () => {
      if (!state.sanitisedText) runTokenise();
      if (navigator.clipboard) {
        navigator.clipboard.writeText(state.sanitisedText).catch(() => {});
      }
      showToast("Copied sanitised prompt (0 original sensitive values).");
    });
  }
  const demoCopyRestoredBtn = document.getElementById("demoCopyRestoredBtn");
  if (demoCopyRestoredBtn) {
    demoCopyRestoredBtn.addEventListener("click", () => {
      if (!state.lastRestoration) return;
      if (navigator.clipboard) {
        navigator.clipboard
          .writeText(state.lastRestoration.restoredText)
          .catch(() => {});
      }
      showToast("Copied locally restored reply.");
    });
  }
  // Connected Gmail Direct-Send Bridge (AI stays masked; originals appear ONLY in Gmail)
  const gmailConnectToggle = document.getElementById("gmailConnectToggle");
  const gmailToggleLabel = document.getElementById("gmailToggleLabel");
  const gmailBridgeStatusText = document.getElementById("gmailBridgeStatusText");
  const demoSendGmailBtn = document.getElementById("demoSendGmailBtn");
  const gmailResultWrap = document.getElementById("gmailResultWrap");

  function clearGmailPreview() {
    if (gmailResultWrap) {
      gmailResultWrap.className = "gmail-result-wrap";
      gmailResultWrap.innerHTML = "";
    }
  }

  function updateGmailBridgeUi() {
    const connected = gmailConnectToggle ? gmailConnectToggle.checked : false;
    if (gmailToggleLabel) {
      gmailToggleLabel.textContent = connected ? "Gmail Connected" : "Gmail Disconnected";
    }
    if (gmailBridgeStatusText) {
      gmailBridgeStatusText.textContent = connected
        ? "Connected: demo@yourcompany.com — Mask stays ON in AI; originals appear ONLY inside Gmail."
        : "Disconnected — Connect Gmail to send directly from AI with originals restored only in Gmail.";
    }
    if (demoSendGmailBtn) {
      demoSendGmailBtn.disabled = !connected;
      demoSendGmailBtn.title = connected
        ? "Simulate sending via Gmail while keeping the AI chat masked"
        : "Connect Gmail first to send directly from AI";
    }
  }

  function handleSendViaGmail() {
    if (!Engine || !gmailResultWrap) return;
    if (gmailConnectToggle && !gmailConnectToggle.checked) {
      showToast("Connect Gmail first to send directly from AI.");
      return;
    }
    if (!state.lastTokenisation) {
      runTokenise();
    }
    if (!state.lastRawAiReply) {
      runSimulatedAiAndRestore("normal");
    }

    const keys = [...state.vault.tokenToOriginal.keys()];
    const emailTok = keys.find((k) => k.startsWith("[EMAIL_")) || "";
    const invTok = keys.find((k) => k.startsWith("[INVOICE_")) || "";
    const hasModFail =
      state.lastRestoration && state.lastRestoration.restorationStatus === "failed";

    const aiDraft = {
      to: hasModFail ? "[email_1]" : emailTok || "[EMAIL_1]",
      subject: invTok
        ? `Follow-up on invoice ${invTok}`
        : `Update from ${state.activeAI} (masked draft)`,
      body: state.lastRawAiReply || state.sanitisedText,
    };

    const prep = Engine.prepareGmailSend(aiDraft, state.vault);
    gmailResultWrap.className = "gmail-result-wrap show";

    if (!prep.allowed) {
      gmailResultWrap.innerHTML = `
        <div class="gmail-result-head">
          <h3>Direct Gmail Send — Blocked Safely</h3>
          <span class="risk-pill risk-high">0 Emails Sent</span>
        </div>
        <div class="gmail-blocked-card">
          <strong>Fail-safe hold triggered:</strong> Zero-Leak refused to send because one or more tokens could not be verified safely (${escapeHtml(
            prep.reasons.join(", ")
          )}). The AI chat history remains masked and no broken placeholder was delivered to a real recipient.
        </div>
      `;
      if (window.ZeroLeakConsole) {
        window.ZeroLeakConsole.recordEvent({
          workflow: "gmail_bridge",
          app: `${state.activeAI} → Gmail (Sim)`,
          actorRole: window.ZeroLeakConsole.getRoleMode(),
          team: "Sales & Success",
          categories: ["PII"],
          findingCount: prep.unknownTokens.length + prep.malformedTokens.length + 1,
          maskedCount: 0,
          action: "gmail_blocked",
          riskScore: 82,
          riskLevel: "critical",
          status: "blocked",
          note: "Fail-safe hold — unresolved or modified token blocked Gmail send.",
        });
      }
      showToast("Gmail send blocked safely — unresolved or modified token.");
      return;
    }

    const warningNote =
      prep.status === "warning_review"
        ? `<div class="ver-alert-box show warn" style="margin:12px 0 0;">Review recommended: duplicated token detected (${escapeHtml(
            prep.duplicateTokens.map((d) => `${d.token} (×${d.count})`).join(", ")
          )}). Confirm before releasing in production.</div>`
        : "";

    gmailResultWrap.innerHTML = `
      <div class="gmail-result-head">
        <h3>Direct Send Complete (Simulated) — Mask Kept ON Inside ${escapeHtml(state.activeAI)}</h3>
        <span class="reply-pane-badge safe">AI Masked · Originals Only in Gmail</span>
      </div>
      <div class="reply-split-grid">
        <div class="gmail-ai-card">
          <div class="gmail-ai-header">
            <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--success-text);margin-bottom:4px;">${escapeHtml(state.activeAI)} Chat History (Never Unmasked)</div>
            <div><strong>To:</strong> <span class="inline-token">${escapeHtml(prep.aiViewPreserved.to)}</span></div>
            <div><strong>Subject:</strong> ${renderSanitisedHtml(prep.aiViewPreserved.subject)}</div>
          </div>
          <div class="gmail-mail-body">${renderSanitisedHtml(prep.aiViewPreserved.body)}</div>
        </div>
        <div class="gmail-mail-card">
          <div class="gmail-mail-header">
            <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#0369a1;margin-bottom:4px;">Gmail Sent &amp; Recipient Inbox (Local Restore)</div>
            <div><strong>From:</strong> demo@yourcompany.com</div>
            <div><strong>To:</strong> <span class="inline-restored">${escapeHtml(prep.gmailPayload.to)}</span></div>
            <div><strong>Subject:</strong> ${escapeHtml(prep.gmailPayload.subject)}</div>
          </div>
          <div class="gmail-mail-body">${escapeHtml(prep.gmailPayload.body).replace(/\n/g, "<br>")}</div>
        </div>
      </div>
      ${warningNote}
    `;

    if (window.ZeroLeakConsole) {
      window.ZeroLeakConsole.recordEvent({
        workflow: "gmail_bridge",
        app: `${state.activeAI} → Gmail (Sim)`,
        actorRole: window.ZeroLeakConsole.getRoleMode(),
        team: "Sales & Success",
        categories: ["PII", "Financial"],
        findingCount: prep.restoredCount,
        maskedCount: prep.restoredCount,
        action: "gmail_sent_masked",
        riskScore: 42,
        riskLevel: "medium",
        status: prep.status,
        note: "Simulated send: AI thread stayed masked; originals restored only in Gmail.",
      });
    }

    // Notice: Panel 2 (What AI Receives) and state.lastRawAiReply stay 100% masked!
    showToast("Sent via Gmail (simulated) — originals visible ONLY in Gmail, mask kept ON in AI.");
  }

  if (gmailConnectToggle) {
    gmailConnectToggle.addEventListener("change", () => {
      updateGmailBridgeUi();
      if (!gmailConnectToggle.checked) clearGmailPreview();
      showToast(
        gmailConnectToggle.checked
          ? "Gmail bridge connected (simulated)."
          : "Gmail bridge disconnected."
      );
    });
  }
  if (demoSendGmailBtn) {
    demoSendGmailBtn.addEventListener("click", handleSendViaGmail);
  }
  updateGmailBridgeUi();

  const clearDemoVaultBtn = document.getElementById("clearDemoVaultBtn");
  if (clearDemoVaultBtn) {
    clearDemoVaultBtn.addEventListener("click", () => {
      Engine.clearVault(state.vault);
      state.lastTokenisation = null;
      state.lastRestoration = null;
      state.sanitisedText = "";
      clearGmailPreview();
      renderVault();
      scanOriginalLive();
      showToast("Local RAM vault cleared.");
    });
  }
  const demoClearBtn = document.getElementById("demoClearBtn");
  if (demoClearBtn) {
    demoClearBtn.addEventListener("click", () => {
      demoOriginalInput.value = "";
      Engine.clearVault(state.vault);
      clearGmailPreview();
      renderVault();
      scanOriginalLive();
      demoOriginalInput.focus();
    });
  }

  document.querySelectorAll("[data-demo-sample]").forEach((btn) => {
    btn.addEventListener("click", () => loadScenario(btn.dataset.demoSample, false));
  });

  document.querySelectorAll("[data-load-business]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.loadBusiness;
      loadScenario(key, true);
      const sim = document.getElementById("simulator");
      if (sim) sim.scrollIntoView({ behavior: "smooth", block: "start" });
      showToast("Loaded scenario into the 3-panel demo.");
    });
  });

  document.querySelectorAll("[data-demo-ai]").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.activeAI = tab.dataset.demoAi;
      document.querySelectorAll("[data-demo-ai]").forEach((t) => {
        const active = t.dataset.demoAi === state.activeAI;
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", String(active));
        t.style.color = active ? "#0f172a" : "#e2e8f0";
      });
    });
  });

  const tryClaudeInSimBtn = document.getElementById("tryClaudeInSimBtn");
  if (tryClaudeInSimBtn) {
    tryClaudeInSimBtn.addEventListener("click", () => {
      state.activeAI = "Claude";
      document.querySelectorAll("[data-demo-ai]").forEach((t) => {
        const active = t.dataset.demoAi === "Claude";
        t.classList.toggle("active", active);
        t.setAttribute("aria-selected", String(active));
        t.style.color = active ? "#0f172a" : "#e2e8f0";
      });
      loadScenario("rahul", true);
      const sim = document.getElementById("simulator");
      if (sim) sim.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  // Custom Company Blocklist CRUD
  function renderBlocklistTags() {
    if (!blocklistTags) return;
    if (state.blocklistTerms.length === 0) {
      blocklistTags.innerHTML =
        '<span style="font-size:12px;color:var(--gray-500)">No custom terms added.</span>';
      return;
    }
    blocklistTags.innerHTML = state.blocklistTerms
      .map(
        (term, idx) =>
          `<span class="blocklist-tag">
            <span>${escapeHtml(term)}</span>
            <button type="button" class="tag-remove-btn" data-index="${idx}" aria-label="Remove ${escapeHtml(term)}">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </span>`
      )
      .join("");

    blocklistTags.querySelectorAll(".tag-remove-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.blocklistTerms.splice(Number(btn.dataset.index), 1);
        renderBlocklistTags();
        scanOriginalLive();
      });
    });
  }

  if (blocklistToggle) {
    blocklistToggle.addEventListener("change", () => {
      state.blocklistEnabled = blocklistToggle.checked;
      if (blocklistControls) {
        blocklistControls.classList.toggle("disabled", !state.blocklistEnabled);
      }
      scanOriginalLive();
      showToast(
        state.blocklistEnabled
          ? "Custom Company Blocklist enabled."
          : "Custom Company Blocklist paused."
      );
    });
  }

  if (blocklistForm) {
    blocklistForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const term = blocklistInput.value.trim();
      if (!term) return;
      if (
        state.blocklistTerms.some(
          (t) => t.toLowerCase() === term.toLowerCase()
        )
      ) {
        showToast(`"${term}" is already in your blocklist.`);
        blocklistInput.value = "";
        return;
      }
      state.blocklistTerms.push(term);
      blocklistInput.value = "";
      renderBlocklistTags();
      scanOriginalLive();
      showToast(`Added "${term}" to local blocklist.`);
    });
  }

  // Initial load with Rahul example fully demonstrated across all 3 panels!
  renderBlocklistTags();
  loadScenario("rahul", true);


  // Pricing Billing Toggle
  const billingToggle = document.getElementById("billingToggle");
  const billingMonthlyLabel = document.getElementById("billingMonthlyLabel");
  const billingAnnualLabel = document.getElementById("billingAnnualLabel");
  const soloPrice = document.getElementById("soloPrice");
  const soloNote = document.getElementById("soloNote");
  const teamPrice = document.getElementById("teamPrice");
  const teamNote = document.getElementById("teamNote");

  function updatePricing() {
    state.annualBilling = billingToggle.checked;
    billingAnnualLabel.classList.toggle("active", state.annualBilling);
    billingMonthlyLabel.classList.toggle("active", !state.annualBilling);

    if (state.annualBilling) {
      soloPrice.textContent = "$9";
      soloNote.textContent = "Billed annually ($108 / year)";
      teamPrice.textContent = "$12";
      teamNote.textContent = "Minimum 5 seats · Billed annually";
    } else {
      soloPrice.textContent = "$12";
      soloNote.textContent = "Billed monthly · Cancel anytime";
      teamPrice.textContent = "$15";
      teamNote.textContent = "Minimum 5 seats · Billed monthly";
    }
  }

  billingToggle.addEventListener("change", updatePricing);
  billingMonthlyLabel.addEventListener("click", () => {
    billingToggle.checked = false;
    updatePricing();
  });
  billingAnnualLabel.addEventListener("click", () => {
    billingToggle.checked = true;
    updatePricing();
  });

  // Interactive Checkout Modal (Demo License Generator)
  const checkoutModal = document.getElementById("checkoutModal");
  const modalTitle = document.getElementById("modalTitle");
  const modalBody = document.getElementById("modalBody");
  const modalCloseBtn = document.getElementById("modalCloseBtn");

  function generateDemoKey(planPrefix) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const chunk = () =>
      Array.from({ length: 4 }, () =>
        chars[Math.floor(Math.random() * chars.length)]
      ).join("");
    return `ZLAS-${planPrefix}-${chunk()}-${chunk()}`;
  }

  function openCheckoutModal(plan) {
    if (plan === "enterprise") {
      modalTitle.textContent = "Enterprise Licensing & Security Packet";
      modalBody.innerHTML = `
        <form id="enterpriseForm">
          <div class="form-group">
            <label class="form-label" for="entEmail">Work Email</label>
            <input class="form-input" id="entEmail" type="email" required placeholder="alex@company.com" />
          </div>
          <div class="form-group">
            <label class="form-label" for="entSeats">Estimated Team Size</label>
            <input class="form-input" id="entSeats" type="number" min="10" value="150" required />
          </div>
          <button type="submit" class="btn btn-dark" style="width:100%">Request Security Packet &amp; Quote</button>
          <p class="demo-notice">Interactive preview — no email is sent externally.</p>
        </form>
      `;
      document
        .getElementById("enterpriseForm")
        .addEventListener("submit", (e) => {
          e.preventDefault();
          const email = document.getElementById("entEmail").value;
          modalBody.innerHTML = `
            <div class="license-success-box">
              <strong>Request Simulated</strong>
              <p style="font-size:13.5px;margin-top:6px;color:var(--success-text)">
                In production, our security team sends the Chrome MDM policy pack and DPA to <strong>${escapeHtml(email)}</strong>.
              </p>
            </div>
            <button type="button" class="btn btn-dark" style="width:100%" id="doneModalBtn">Done</button>
          `;
          document
            .getElementById("doneModalBtn")
            .addEventListener("click", closeCheckoutModal);
        });
    } else {
      const isTeam = plan === "team";
      const unitPrice = isTeam
        ? state.annualBilling
          ? 12
          : 15
        : state.annualBilling
        ? 9
        : 12;
      const defaultSeats = isTeam ? 10 : 1;
      modalTitle.textContent = isTeam
        ? "Buy Team License"
        : "Buy Solo License";

      modalBody.innerHTML = `
        <form id="checkoutForm">
          <div class="form-group">
            <label class="form-label" for="buyerEmail">Work Email (for instant License Key)</label>
            <input class="form-input" id="buyerEmail" type="email" required placeholder="ceo@company.com" />
          </div>
          ${
            isTeam
              ? `<div class="form-group">
                   <label class="form-label" for="seatCount">Number of Seats (min 5)</label>
                   <input class="form-input tabular" id="seatCount" type="number" min="5" max="500" value="${defaultSeats}" required />
                 </div>`
              : ""
          }
          <div class="checkout-summary">
            <div>
              <div style="font-size:13px;font-weight:600;color:var(--gray-900)">${
                isTeam ? "Team Plan" : "Solo Plan"
              } (${state.annualBilling ? "Annual" : "Monthly"})</div>
              <span id="summaryBreakdown">$${unitPrice} × ${defaultSeats} ${
        defaultSeats === 1 ? "seat" : "seats"
      } / mo</span>
            </div>
            <strong id="summaryTotal">$${unitPrice * defaultSeats}/mo</strong>
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%">Generate Instant License Key (Demo)</button>
          <p class="demo-notice">Interactive checkout preview — no card is charged.</p>
        </form>
      `;

      const seatInput = document.getElementById("seatCount");
      if (seatInput) {
        seatInput.addEventListener("input", () => {
          const seats = Math.max(5, Number(seatInput.value) || 5);
          document.getElementById(
            "summaryBreakdown"
          ).textContent = `$${unitPrice} × ${seats} seats / mo`;
          document.getElementById("summaryTotal").textContent = `$${
            unitPrice * seats
          }/mo`;
        });
      }

      document
        .getElementById("checkoutForm")
        .addEventListener("submit", (e) => {
          e.preventDefault();
          const email = document.getElementById("buyerEmail").value;
          const key = generateDemoKey(isTeam ? "TEAM" : "SOLO");
          modalBody.innerHTML = `
            <div class="license-success-box">
              <strong style="color:var(--success-text)">Sample License Key Generated</strong>
              <p style="font-size:13px;color:var(--gray-700);margin-top:6px">
                Preview for <strong>${escapeHtml(email)}</strong>. Paste into Chrome after installing Zero-Leak AI Shield:
              </p>
              <div class="license-key-display">
                <span id="generatedKeyText">${key}</span>
                <button type="button" class="btn btn-outline btn-sm" id="copyKeyBtn">Copy</button>
              </div>
            </div>
            <button type="button" class="btn btn-dark" style="width:100%" id="doneModalBtn">Return to Site</button>
          `;
          document
            .getElementById("copyKeyBtn")
            .addEventListener("click", () => {
              if (navigator.clipboard) {
                navigator.clipboard.writeText(key).catch(() => {});
              }
              showToast("License key copied to clipboard.");
            });
          document
            .getElementById("doneModalBtn")
            .addEventListener("click", closeCheckoutModal);
        });
    }

    checkoutModal.classList.add("open");
  }

  function closeCheckoutModal() {
    checkoutModal.classList.remove("open");
  }

  document.querySelectorAll("[data-plan]").forEach((btn) => {
    btn.addEventListener("click", () => openCheckoutModal(btn.dataset.plan));
  });

  modalCloseBtn.addEventListener("click", closeCheckoutModal);
  checkoutModal.addEventListener("click", (e) => {
    if (e.target === checkoutModal) closeCheckoutModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && checkoutModal.classList.contains("open")) {
      closeCheckoutModal();
    }
  });

  // FAQ Accordion
  document.querySelectorAll(".faq-trigger").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const item = trigger.closest(".faq-item");
      const isOpen = item.classList.contains("open");
      document.querySelectorAll(".faq-item").forEach((el) => {
        el.classList.remove("open");
        const t = el.querySelector(".faq-trigger");
        if (t) t.setAttribute("aria-expanded", "false");
      });
      if (!isOpen) {
        item.classList.add("open");
        trigger.setAttribute("aria-expanded", "true");
      }
    });
  });

  // Mobile Menu Drawer
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const mobileDrawer = document.getElementById("mobileDrawer");
  const menuIconOpen = document.getElementById("menuIconOpen");
  const menuIconClose = document.getElementById("menuIconClose");

  function closeMobileDrawer() {
    mobileDrawer.classList.remove("open");
    mobileDrawer.setAttribute("aria-hidden", "true");
    mobileMenuBtn.setAttribute("aria-expanded", "false");
    menuIconOpen.style.display = "block";
    menuIconClose.style.display = "none";
  }

  mobileMenuBtn.addEventListener("click", () => {
    const isOpen = mobileDrawer.classList.contains("open");
    if (isOpen) {
      closeMobileDrawer();
    } else {
      mobileDrawer.classList.add("open");
      mobileDrawer.setAttribute("aria-hidden", "false");
      mobileMenuBtn.setAttribute("aria-expanded", "true");
      menuIconOpen.style.display = "none";
      menuIconClose.style.display = "block";
    }
  });

  mobileDrawer.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeMobileDrawer);
  });

  // Initial Render handled by loadScenario("rahul", true) above
})();

/* ==========================================================================
   Enterprise Platform Suite & Control Plane Interactive Preview
   100% client-side simulated workspace data covering all 16 capabilities.
   ========================================================================== */
(function () {
  "use strict";

  const controlPlaneEl = document.getElementById("controlPlane");
  const capGrid = document.getElementById("capabilitiesGrid");
  if (!controlPlaneEl) return;

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const toastEl = document.getElementById("simToast");
  let toastTimer = null;
  function notify(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2800);
  }

  // Exact 16 Enterprise Capabilities (note: vendor-neutral name for Autonomous Investigation)
  const CAPABILITIES = [
    {
      cat: "saas",
      catLabel: "SaaS DLP",
      mode: "Enterprise",
      title: "Remove inadvertent sensitive data exposure across 12+ SaaS apps",
      desc: "Continuously detects and remediates public links, external shares, and exposed secrets across Drive, Slack, GitHub, SharePoint, Notion, and more.",
      tab: "saas",
    },
    {
      cat: "saas",
      catLabel: "SaaS Posture",
      mode: "Enterprise",
      title: "Revoke data access misconfigurations",
      desc: "Finds overly permissive ACLs ('Anyone with link', stale external guests) and revokes exposure with one click or automated policy.",
      tab: "saas",
    },
    {
      cat: "saas",
      catLabel: "Email Security",
      mode: "Enterprise",
      title: "Email encryption",
      desc: "Automatically classifies outbound mail containing PII or financials and wraps payloads with client-side envelope encryption.",
      tab: "saas",
    },
    {
      cat: "saas",
      catLabel: "Classification",
      mode: "Local + AI",
      title: "AI-based content classification",
      desc: "Combines semantic classifiers with pattern detection to label secrets, PII, financials, and confidential M&A language accurately.",
      tab: "saas",
    },
    {
      cat: "endpoint",
      catLabel: "Shadow AI",
      mode: "Endpoint",
      title: "Prevent Shadow AI",
      desc: "Discovers unapproved browser AI apps and extensions on employee laptops and lets admins allow, coach, or block usage.",
      tab: "lineage",
    },
    {
      cat: "endpoint",
      catLabel: "DLP Protection",
      mode: "Local + Agent",
      title: "Stop data exfiltration from Endpoints and Browsers",
      desc: "Inspects pastes, uploads, and downloads across browsers and managed endpoints before sensitive files leave corporate control.",
      tab: "lineage",
    },
    {
      cat: "saas",
      catLabel: "Data Lineage",
      mode: "Enterprise",
      title: "AI-based data lineage",
      desc: "Maps how sensitive files travel from SaaS storage to endpoint downloads, browser tabs, IDE prompts, and outbound channels.",
      tab: "lineage",
    },
    {
      cat: "endpoint",
      catLabel: "Investigation",
      mode: "Autonomous AI",
      title: "AI-Powered Autonomous Investigation",
      desc: "Triages alerts automatically by correlating OTel spans, lineage hops, and payload classification into an executive remediation brief.",
      tab: "lineage",
    },
    {
      cat: "saas",
      catLabel: "Discovery",
      mode: "Enterprise",
      title: "Data discovery and classification (data at rest)",
      desc: "Scans resting repositories, buckets, and cloud drives to index regulated data before employees ever copy it into AI tools.",
      tab: "saas",
    },
    {
      cat: "agents",
      catLabel: "IDE Hooks",
      mode: "Local Hook",
      title: "Hooks enforcement on Cursor, Claude Code & VS Code",
      desc: "Enforces guardrails across developer prompts, MCP tool calls, tool responses, and shell commands inside coding agents.",
      tab: "agents",
    },
    {
      cat: "agents",
      catLabel: "MCP Discovery",
      mode: "Local Agent",
      title: "Local stdio MCP server discovery and inventory",
      desc: "Enumerates locally spawned stdio MCP servers from IDE configs and developer processes with full command provenance.",
      tab: "agents",
    },
    {
      cat: "agents",
      catLabel: "MCP Discovery",
      mode: "Enterprise",
      title: "Remote HTTP and SSE MCP server discovery and inventory",
      desc: "Inventories remote HTTP and SSE MCP endpoints connected from employee IDEs and agents, flagging unapproved hosts.",
      tab: "agents",
    },
    {
      cat: "agents",
      catLabel: "Shadow MCP",
      mode: "Risk Scoring",
      title: "Shadow MCP detection with per-server risk scoring",
      desc: "Scores every discovered MCP server by permission scope, transport security, unsigned source, and sensitive data access.",
      tab: "agents",
    },
    {
      cat: "agents",
      catLabel: "Audit Trail",
      mode: "OpenTelemetry",
      title: "OpenTelemetry audit trail for Claude Code work",
      desc: "Exports structured OTel spans covering Claude Code prompts, tool invocations, blocks, and policy decisions to your SIEM.",
      tab: "agents",
    },
    {
      cat: "agents",
      catLabel: "Compliance API",
      mode: "Claude Enterprise",
      title: "Claude Compliance API monitoring",
      desc: "Monitors Claude Enterprise conversations, files, projects, and activity feeds continuously for policy violations.",
      tab: "lineage",
    },
    {
      cat: "agents",
      catLabel: "Dev Code Masking",
      mode: "Local · Reversible",
      title: "Client-project code masking for AI coding agents",
      desc: "Anonymizes client names, internal domains, DB URIs, S3 buckets, org scopes & secrets inside code with syntax-safe reversible tokens for Cursor, Claude Code & VS Code.",
      tab: "codemask",
    },
    {
      cat: "policy",
      catLabel: "Policy Engine",
      mode: "No-Policy Default",
      title: "One policy set across endpoint, SaaS and agents",
      desc: "Define rules once and enforce consistently everywhere — shipping with a safe no-policy default until you explicitly enable enforcement.",
      tab: "policy",
    },
  ];

  // Control Plane State
  const cpState = {
    activeFilter: "all",
    activeTab: "agents",
    hooks: [
      {
        agent: "Cursor",
        scopes: { Prompts: true, "MCP Tool Calls": true, "Tool Responses": true, Shell: false },
      },
      {
        agent: "Claude Code",
        scopes: { Prompts: true, "MCP Tool Calls": true, "Tool Responses": true, Shell: true },
      },
      {
        agent: "VS Code",
        scopes: { Prompts: true, "MCP Tool Calls": false, "Tool Responses": true, Shell: false },
      },
    ],
    mcpServers: [
      {
        name: "unknown-db-query-mcp",
        detail: "npx -y @unverified/db-mcp",
        transport: "stdio",
        shadow: true,
        risk: 92,
        status: "flagged",
      },
      {
        name: "ext-analytics-sse",
        detail: "https://mcp.thirdparty-ai.io/sse",
        transport: "SSE",
        shadow: true,
        risk: 78,
        status: "flagged",
      },
      {
        name: "corp-jira-remote",
        detail: "https://mcp.internal.acme/http",
        transport: "HTTP",
        shadow: false,
        risk: 34,
        status: "approved",
      },
      {
        name: "local-git-readonly",
        detail: "/usr/local/bin/mcp-git --ro",
        transport: "stdio",
        shadow: false,
        risk: 14,
        status: "approved",
      },
    ],
    otelSpans: [
      {
        ts: "06:34:12Z",
        trace: "tr_8a2f1c",
        span: "claude_code.prompt.scan",
        action: "MASKED",
        detail: "tokens=[API_KEY_1]",
        cls: "allowed",
      },
      {
        ts: "06:35:04Z",
        trace: "tr_91e04b",
        span: "claude_code.mcp.tool_call",
        action: "BLOCKED",
        detail: "server=unknown-db-query-mcp risk=92",
        cls: "blocked",
      },
    ],
    saasApps: [
      { name: "Google Drive", flagged: true },
      { name: "Slack", flagged: true },
      { name: "GitHub", flagged: true },
      { name: "SharePoint", flagged: false },
      { name: "OneDrive", flagged: false },
      { name: "Jira", flagged: false },
      { name: "Confluence", flagged: false },
      { name: "Notion", flagged: true },
      { name: "Box", flagged: false },
      { name: "Dropbox", flagged: false },
      { name: "Salesforce", flagged: false },
      { name: "Gmail / Exchange", flagged: false },
    ],
    exposures: [
      {
        id: "exp1",
        app: "Google Drive",
        asset: "Q4_Apollo_Pricing.xlsx",
        classification: "Financial · Confidential",
        clsType: "default",
        issue: "Anyone with link can view",
        fixed: false,
      },
      {
        id: "exp2",
        app: "Slack",
        asset: "#eng-deploys (snippet)",
        classification: "API Secret",
        clsType: "secret",
        issue: "OpenAI prod key posted publicly",
        fixed: false,
      },
      {
        id: "exp3",
        app: "GitHub",
        asset: "acme/billing-scripts",
        classification: "Credential · PII",
        clsType: "secret",
        issue: "Hardcoded key in public gist",
        fixed: false,
      },
      {
        id: "exp4",
        app: "Notion",
        asset: "Client Onboarding SOP",
        classification: "PII · Invoice",
        clsType: "default",
        issue: "External guest edit enabled",
        fixed: false,
      },
    ],
    shadowAI: [
      { id: "sh1", name: "FreePDF-GPT Chrome Extension", info: "14 endpoints · Uploads raw PDFs", blocked: false },
      { id: "sh2", name: "QuickSummary.ai (Web)", info: "7 endpoints · Unapproved domain", blocked: false },
      { id: "sh3", name: "Claude Enterprise (Corp)", info: "Approved SSO workspace", blocked: false, approved: true },
    ],
    complianceTab: "conversations",
    complianceData: {
      conversations: [
        { res: "Conv #4812 — Q4 Apollo summary", owner: "m.patel@acme.com", cls: "Confidential", action: "Masked", ts: "6m ago" },
        { res: "Conv #4809 — Refund email draft", owner: "s.chen@acme.com", cls: "PII · Amount", action: "Masked", ts: "18m ago" },
      ],
      files: [
        { res: "board_forecast_v3.csv", owner: "finance@acme.com", cls: "Financial", action: "Quarantined", ts: "22m ago" },
        { res: "api_gateway_log.txt", owner: "d.kumar@acme.com", cls: "API Secret", action: "Redacted", ts: "1h ago" },
      ],
      projects: [
        { res: "Project Apollo — Legal Review", owner: "legal@acme.com", cls: "M&A Restricted", action: "Policy Enforced", ts: "2h ago" },
        { res: "Customer Success Playbook", owner: "cs@acme.com", cls: "Internal", action: "Allowed", ts: "3h ago" },
      ],
      activity: [
        { res: "External share attempt blocked", owner: "m.patel@acme.com", cls: "Confidential", action: "Blocked", ts: "4m ago" },
        { res: "OTel sink sync succeeded", owner: "system", cls: "Audit", action: "Logged", ts: "12m ago" },
      ],
    },
    // Unified Policy Set starts in SAFE NO-POLICY DEFAULT (all enforcement off)
    policies: [
      {
        id: "mask_secrets",
        name: "Mask API keys & credentials",
        desc: "Tokenize secrets before leaving browser or IDE",
        scopes: ["Browser", "Endpoint", "Agents"],
        enabled: false,
      },
      {
        id: "block_shadow_mcp",
        name: "Block unapproved Shadow MCP servers",
        desc: "Deny stdio/HTTP/SSE MCP servers scoring >= 75 risk",
        scopes: ["Agents", "Endpoint"],
        enabled: false,
      },
      {
        id: "encrypt_pii_email",
        name: "Encrypt outbound emails with PII/financials",
        desc: "Apply AES-256 envelope encryption automatically",
        scopes: ["SaaS", "Endpoint"],
        enabled: false,
      },
      {
        id: "revoke_public_links",
        name: "Auto-revoke public SaaS share links",
        desc: "Remediate 'Anyone with link' misconfigurations across 12+ apps",
        scopes: ["SaaS"],
        enabled: false,
      },
      {
        id: "ide_hooks_hard_block",
        name: "Enforce hard-block IDE shell hooks",
        desc: "Stop dangerous shell commands exfiltrating .env or keys",
        scopes: ["Agents"],
        enabled: false,
      },
      {
        id: "mask_client_code",
        name: "Mask client identifiers in AI coding agents",
        desc: "Anonymize client names, DB URIs, S3 buckets & internal URLs before agent calls",
        scopes: ["Agents", "Endpoint"],
        enabled: false,
      },
    ],
  };

  function switchCpTab(tabName) {
    cpState.activeTab = tabName;
    document.querySelectorAll(".cp-tab").forEach((btn) => {
      const active = btn.dataset.cpTab === tabName;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".cp-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `cpPanel-${tabName}`);
    });
  }

  // Render Capability Cards (no-op if #capabilitiesGrid is omitted)
  function renderCapabilities() {
    if (!capGrid) return;
    capGrid.innerHTML = CAPABILITIES.map((c) => {
      const hidden = cpState.activeFilter !== "all" && c.cat !== cpState.activeFilter;
      const pillCls = c.mode.includes("Local") || c.mode.includes("No-Policy") ? "cap-mode-pill local" : "cap-mode-pill";
      return `
        <article class="cap-card${hidden ? " hidden" : ""}">
          <div class="cap-meta-row">
            <span class="cap-cat-tag">${esc(c.catLabel)}</span>
            <span class="${pillCls}">${esc(c.mode)}</span>
          </div>
          <h3>${esc(c.title)}</h3>
          <p>${esc(c.desc)}</p>
          <button type="button" class="cap-preview-link" data-jump-tab="${esc(c.tab)}">
            Preview in Console →
          </button>
        </article>
      `;
    }).join("");

    capGrid.querySelectorAll("[data-jump-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchCpTab(btn.dataset.jumpTab);
        const cp = document.getElementById("controlPlane");
        if (cp) cp.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  document.querySelectorAll("[data-cap-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      cpState.activeFilter = btn.dataset.capFilter;
      document.querySelectorAll("[data-cap-filter]").forEach((b) => {
        b.classList.toggle("active", b.dataset.capFilter === cpState.activeFilter);
      });
      renderCapabilities();
    });
  });

  document.querySelectorAll(".cp-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchCpTab(tab.dataset.cpTab));
  });

  // Tab 1: Hooks Matrix, MCP Table & OTel Audit Log
  function renderHooks() {
    const el = document.getElementById("hooksMatrix");
    el.innerHTML = cpState.hooks
      .map(
        (h, hi) => `
        <div class="hook-row">
          <span class="hook-agent-name">${esc(h.agent)}</span>
          <div class="hook-scopes">
            ${Object.entries(h.scopes)
              .map(
                ([scope, on]) =>
                  `<button type="button" class="hook-chip${on ? " on" : ""}" data-hi="${hi}" data-scope="${esc(scope)}">${on ? "✓ " : ""}${esc(scope)}</button>`
              )
              .join("")}
          </div>
        </div>
      `
      )
      .join("");

    el.querySelectorAll(".hook-chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        const hi = Number(btn.dataset.hi);
        const scope = btn.dataset.scope;
        cpState.hooks[hi].scopes[scope] = !cpState.hooks[hi].scopes[scope];
        renderHooks();
        notify(`${cpState.hooks[hi].agent} ${scope} hook ${cpState.hooks[hi].scopes[scope] ? "enabled" : "paused"}.`);
      });
    });
  }

  function renderMcpTable() {
    const tbody = document.getElementById("mcpTableBody");
    const summary = document.getElementById("mcpRiskSummary");
    const shadowCount = cpState.mcpServers.filter((s) => s.shadow && s.status !== "blocked").length;
    summary.textContent = `${cpState.mcpServers.length} servers · ${shadowCount} unblocked Shadow MCP`;

    tbody.innerHTML = cpState.mcpServers
      .map((s, i) => {
        const riskCls = s.risk >= 75 ? "risk-high" : s.risk >= 40 ? "risk-med" : "risk-low";
        const statusText = s.status === "blocked" ? "Blocked" : s.status === "approved" ? "Approved" : "Review";
        const btnLabel = s.status === "blocked" ? "Approve" : "Block";
        return `
          <tr>
            <td>
              <strong style="color:var(--gray-900);display:block">${esc(s.name)}${s.shadow ? '<span class="shadow-badge">Shadow</span>' : ""}</strong>
              <span class="mono" style="font-size:11px;color:var(--gray-500)">${esc(s.detail)}</span>
            </td>
            <td><span class="transport-pill">${esc(s.transport)}</span></td>
            <td>${s.shadow ? "Unregistered" : "Managed"}</td>
            <td><span class="risk-pill ${riskCls}">${s.risk}/100</span></td>
            <td>${esc(statusText)}</td>
            <td><button type="button" class="btn ${s.status === "blocked" ? "btn-outline" : "btn-dark"} btn-sm" data-mcp-idx="${i}">${btnLabel}</button></td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll("[data-mcp-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = cpState.mcpServers[Number(btn.dataset.mcpIdx)];
        s.status = s.status === "blocked" ? "approved" : "blocked";
        if (s.status === "blocked") {
          appendOtel("claude_code.mcp.policy", "BLOCKED", `server=${s.name} transport=${s.transport}`, "blocked");
        } else {
          appendOtel("claude_code.mcp.policy", "APPROVED", `server=${s.name} transport=${s.transport}`, "allowed");
        }
        renderMcpTable();
        notify(`${s.name} ${s.status}.`);
      });
    });
  }

  function renderOtel() {
    const consoleEl = document.getElementById("otelConsole");
    consoleEl.innerHTML = cpState.otelSpans
      .map(
        (sp) =>
          `<div class="otel-line ${esc(sp.cls)}">[${esc(sp.ts)}] trace=${esc(sp.trace)} span=${esc(sp.span)} action=${esc(sp.action)} ${esc(sp.detail)}</div>`
      )
      .join("");
  }

  function appendOtel(span, action, detail, cls) {
    const now = new Date().toISOString().slice(11, 19) + "Z";
    const trace = "tr_" + Math.random().toString(16).slice(2, 8);
    cpState.otelSpans.unshift({ ts: now, trace, span, action, detail, cls });
    if (cpState.otelSpans.length > 10) cpState.otelSpans.pop();
    renderOtel();
  }

  document.getElementById("testHookBtn").addEventListener("click", () => {
    appendOtel(
      "claude_code.shell.pre_exec",
      "BLOCKED",
      'cmd="curl -d @.env ..." reason=SECRET_EXFIL',
      "blocked"
    );
    notify("Claude Code shell hook blocked .env exfiltration (OTel logged).");
  });

  document.getElementById("emitOtelBtn").addEventListener("click", () => {
    appendOtel(
      "claude_code.tool_response.scan",
      "MASKED",
      "tokens=[EMAIL_1],[AMOUNT_1] latency_ms=1.4",
      "allowed"
    );
    notify("Sample OpenTelemetry span emitted.");
  });

  // Tab 2: 12+ SaaS Apps Exposure, Access Revocation & Email Encryption
  function renderSaas() {
    document.getElementById("saasAppsStrip").innerHTML = cpState.saasApps
      .map((a) => `<span class="saas-app-pill${a.flagged ? " flagged" : ""}">${esc(a.name)}</span>`)
      .join("");

    const openCount = cpState.exposures.filter((e) => !e.fixed).length;
    document.getElementById("saasExposureSummary").textContent = `12 connected apps · ${openCount} open exposures`;

    const tbody = document.getElementById("saasExposureBody");
    tbody.innerHTML = cpState.exposures
      .map(
        (e, i) => `
        <tr>
          <td><strong style="color:var(--gray-900)">${esc(e.app)}</strong></td>
          <td class="mono" style="font-size:11.5px">${esc(e.asset)}</td>
          <td><span class="class-badge${e.clsType === "secret" ? " secret" : ""}">${esc(e.classification)}</span></td>
          <td>${esc(e.issue)}</td>
          <td>
            ${
              e.fixed
                ? '<span class="status-remediated">✓ Access Revoked</span>'
                : `<button type="button" class="btn btn-dark btn-sm" data-exp-idx="${i}">Revoke / Fix</button>`
            }
          </td>
        </tr>
      `
      )
      .join("");

    tbody.querySelectorAll("[data-exp-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const exp = cpState.exposures[Number(btn.dataset.expIdx)];
        exp.fixed = true;
        const appObj = cpState.saasApps.find((a) => a.name === exp.app);
        if (appObj) appObj.flagged = false;
        renderSaas();
        notify(`Revoked exposure on ${exp.app} (${exp.asset}).`);
      });
    });
  }

  document.getElementById("encryptEmailBtn").addEventListener("click", () => {
    const rec = document.getElementById("encRecipient").value.trim() || "recipient@example.com";
    const msg = document.getElementById("encMessage").value;
    const labels = [];
    if (/@/.test(msg) || /#?INV/i.test(msg)) labels.push("Client / Invoice");
    if (/[$€£]\d/.test(msg)) labels.push("Financial");
    if (/Project Apollo/i.test(msg)) labels.push("Confidential Codename");
    if (/sk-/.test(msg)) labels.push("API Secret");
    if (labels.length === 0) labels.push("Standard Internal");

    const encoded = btoa(unescape(encodeURIComponent(`${rec}|${msg}`))).slice(0, 96);
    document.getElementById("encDecision").innerHTML = `AI Classification: <strong>${esc(labels.join(", "))}</strong> → Policy: <strong>AES-256-GCM Envelope Encryption (simulated)</strong>`;
    const outEl = document.getElementById("encOutput");
    outEl.style.display = "block";
    outEl.textContent = `-----BEGIN ZERO-LEAK ENCRYPTED MAIL-----\nTo: ${rec}\nCipher: AES-256-GCM (Key Wrapped Locally)\nPayload: ${encoded}...\n-----END ZERO-LEAK ENCRYPTED MAIL-----`;
    notify("Email classified and wrapped in encrypted envelope preview.");
  });

  // Tab 3: Shadow AI, Autonomous Investigation & Claude Compliance API
  function renderShadowAI() {
    const el = document.getElementById("shadowAiList");
    el.innerHTML = cpState.shadowAI
      .map(
        (s, i) => `
        <div class="shadow-item">
          <div>
            <strong>${esc(s.name)}</strong>
            <span>${esc(s.info)}</span>
          </div>
          ${
            s.approved
              ? '<span class="cap-mode-pill local">Approved</span>'
              : `<button type="button" class="btn ${s.blocked ? "btn-outline" : "btn-dark"} btn-sm" data-sh-idx="${i}">${s.blocked ? "Unblock" : "Block"}</button>`
          }
        </div>
      `
      )
      .join("");

    el.querySelectorAll("[data-sh-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const s = cpState.shadowAI[Number(btn.dataset.shIdx)];
        s.blocked = !s.blocked;
        renderShadowAI();
        notify(`${s.name} ${s.blocked ? "blocked on endpoints & browsers" : "allowed"}.`);
      });
    });
  }

  document.getElementById("runInvestigationBtn").addEventListener("click", () => {
    const container = document.getElementById("investigationSteps");
    const steps = [
      "1. Correlated OTel span tr_91e04b with Google Drive lineage for Q4_Apollo_Pricing.xlsx.",
      "2. Identified unverified stdio server unknown-db-query-mcp (risk score 92/100).",
      "3. Classified leaked payload: Financial ($45,000) + API key (sk-proj-...) — masked before egress.",
      "4. Recommendation: Block Shadow MCP server and revoke public link on Q4_Apollo_Pricing.xlsx.",
    ];
    container.innerHTML = "";
    steps.forEach((txt, idx) => {
      setTimeout(() => {
        const div = document.createElement("div");
        div.className = "inv-step done";
        div.textContent = "✓ " + txt;
        container.appendChild(div);
      }, idx * 240);
    });
    notify("Autonomous investigation completed (simulated triage).");
  });

  function renderCompliance() {
    const rows = cpState.complianceData[cpState.complianceTab] || [];
    document.getElementById("complianceTableBody").innerHTML = rows
      .map(
        (r) => `
        <tr>
          <td><strong style="color:var(--gray-900)">${esc(r.res)}</strong></td>
          <td class="mono" style="font-size:11.5px">${esc(r.owner)}</td>
          <td><span class="class-badge">${esc(r.cls)}</span></td>
          <td>${esc(r.action)}</td>
          <td style="color:var(--gray-500)">${esc(r.ts)}</td>
        </tr>
      `
      )
      .join("");
  }

  document.querySelectorAll("[data-compliance-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      cpState.complianceTab = tab.dataset.complianceTab;
      document.querySelectorAll("[data-compliance-tab]").forEach((t) => {
        t.classList.toggle("active", t.dataset.complianceTab === cpState.complianceTab);
      });
      renderCompliance();
    });
  });

  // Tab 4: Unified Policy Set (No-Policy Default)
  function renderPolicies() {
    const el = document.getElementById("policyRows");
    el.innerHTML = cpState.policies
      .map(
        (p, i) => `
        <div class="policy-row">
          <div>
            <strong>${esc(p.name)}</strong>
            <small>${esc(p.desc)}</small>
            <div class="policy-scopes">
              ${p.scopes.map((sc) => `<span class="policy-scope-chip">${esc(sc)}</span>`).join("")}
            </div>
          </div>
          <label class="switch" aria-label="Toggle ${esc(p.name)}">
            <input type="checkbox" data-pol-idx="${i}" ${p.enabled ? "checked" : ""} />
            <span class="switch-slider"></span>
          </label>
        </div>
      `
      )
      .join("");

    el.querySelectorAll("[data-pol-idx]").forEach((chk) => {
      chk.addEventListener("change", () => {
        cpState.policies[Number(chk.dataset.polIdx)].enabled = chk.checked;
        renderPolicyJson();
      });
    });

    renderPolicyJson();
  }

  function renderPolicyJson() {
    const activeCount = cpState.policies.filter((p) => p.enabled).length;
    const payload = {
      schema: "zero-leak.policy/v1",
      defaultMode: activeCount === 0 ? "NO_POLICY_MONITOR_ONLY" : "CUSTOM_ENFORCE",
      scopes: ["endpoint", "browser", "saas", "agents"],
      rules: Object.fromEntries(cpState.policies.map((p) => [p.id, p.enabled ? "enforce" : "off"])),
    };
    document.getElementById("policyJsonPre").textContent = JSON.stringify(payload, null, 2);
  }

  document.getElementById("resetNoPolicyBtn").addEventListener("click", () => {
    cpState.policies.forEach((p) => (p.enabled = false));
    renderPolicies();
    notify("Reset to safe no-policy default (monitor only).");
  });

  document.getElementById("copyPolicyBtn").addEventListener("click", () => {
    const json = document.getElementById("policyJsonPre").textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(json).catch(() => {});
    notify("Unified Policy JSON copied.");
  });

  window.addEventListener("zlas:otel", (ev) => {
    const d = ev.detail;
    if (d && d.span) {
      appendOtel(d.span, d.action || "MASKED", d.detail || "", d.cls || "allowed");
    }
  });

  // Initial render
  renderCapabilities();
  renderHooks();
  renderMcpTable();
  renderOtel();
  renderSaas();
  renderShadowAI();
  renderCompliance();
  renderPolicies();
})();

/* ==========================================================================
   Client-Project Code Masking Engine (Cursor / Claude Code / VS Code)
   100% local syntax-safe detection, masking & reversible patch restoration.
   ========================================================================== */
(function () {
  "use strict";

  const devCodeInput = document.getElementById("devCodeInput");
  if (!devCodeInput) return;

  const clientProfileSelect = document.getElementById("clientProfileSelect");
  const devAgentSelect = document.getElementById("devAgentSelect");
  const codeAliasTags = document.getElementById("codeAliasTags");
  const codeAliasForm = document.getElementById("codeAliasForm");
  const codeAliasInput = document.getElementById("codeAliasInput");
  const codeFileName = document.getElementById("codeFileName");
  const codeDetectedCount = document.getElementById("codeDetectedCount");
  const codeEditorWrap = document.getElementById("codeEditorWrap");
  const codeStatusBar = document.getElementById("codeStatusBar");
  const codeStatusText = document.getElementById("codeStatusText");
  const codeStatusActions = document.getElementById("codeStatusActions");
  const codeRoundtripWrap = document.getElementById("codeRoundtripWrap");
  const codeAgentPaneTitle = document.getElementById("codeAgentPaneTitle");
  const codeAgentPanePre = document.getElementById("codeAgentPanePre");
  const codeLocalPanePre = document.getElementById("codeLocalPanePre");
  const copyMaskedCodeBtn = document.getElementById("copyMaskedCodeBtn");
  const copyRestoredCodeBtn = document.getElementById("copyRestoredCodeBtn");
  const codeVaultList = document.getElementById("codeVaultList");
  const codeVaultCount = document.getElementById("codeVaultCount");
  const toastEl = document.getElementById("simToast");

  let toastTimer = null;
  function notify(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2800);
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  const PROFILES = {
    acme: {
      name: "AcmeCorp — Project Apollo",
      aliases: ["AcmeCorp", "Project Apollo", "acme_prod_99"],
      samples: {
        api: {
          file: "billing-service.ts",
          code: `// AcmeCorp — Project Apollo billing client
import { createClient } from "@acmecorp/billing-sdk";

const DB_URL = "postgres://svc_billing:S3cr3tPass!@prod-db.acmecorp.internal:5432/apollo_prod";
const API_BASE = "https://api.acmecorp.internal/v2/invoices";
const ARCHIVE_BUCKET = "s3://acmecorp-client-invoices";

export const billing = createClient({
  apiKey: "sk-proj-98a7f6d5s4a3f2g1h0j9k8l7",
  tenantId: "acme_prod_99",
  endpoint: API_BASE,
  bucket: ARCHIVE_BUCKET,
});`,
        },
        sdk: {
          file: "webhook_handler.py",
          code: `# Client: AcmeCorp (Project Apollo) webhook handler
WEBHOOK_OWNER = "priya.sharma@acmecorp.com"
ENDPOINT = "https://hooks.acmecorp.internal/webhooks/billing"
PROD_KEY = "sk-proj-44m9k2p8q1w7e5r3t6y0u2i4"
TENANT = "acme_prod_99"

def verify_event(headers: dict, body: bytes) -> bool:
    return headers.get("X-Client-Org") == "AcmeCorp"`,
        },
        env: {
          file: ".env.production",
          code: `# AcmeCorp Project Apollo production environment
AWS_ACCOUNT_ID=481516234209
DATABASE_URL=postgres://apollo_admin:T0pS3cr3t@db.acmecorp.internal:5432/apollo_prod
S3_BACKUP_BUCKET=s3://acmecorp-apollo-backups
CLIENT_SUPPORT_EMAIL=ops@acmecorp.com
OPENAI_API_KEY=sk-proj-98a7f6d5s4a3f2g1h0j9k8l7`,
        },
      },
    },
    finbank: {
      name: "FinBank — Core Ledger",
      aliases: ["FinBank", "Core Ledger", "finbank_eu_01"],
      samples: {
        api: {
          file: "ledger-sync.ts",
          code: `// FinBank — Core Ledger reconciliation service
import { LedgerClient } from "@finbank/core-sdk";

const DB_URL = "postgres://ledger_rw:VaultKey99@eu-db.finbank.internal:5432/core_ledger";
const API_BASE = "https://ledger.finbank.internal/v1/settlements";
const EXPORT_BUCKET = "s3://finbank-eu-settlements";

export const client = new LedgerClient({
  apiKey: "sk-proj-71z8x9c0v2b4n6m8q1w3e5r7",
  tenantId: "finbank_eu_01",
  endpoint: API_BASE,
  bucket: EXPORT_BUCKET,
});`,
        },
        sdk: {
          file: "settlement_worker.py",
          code: `# Client: FinBank (Core Ledger)
COMPLIANCE_CONTACT = "audit@finbank.io"
INTERNAL_URL = "https://risk.finbank.internal/api/score"
TENANT = "finbank_eu_01"
API_SECRET = "sk-proj-33a4s5d6f7g8h9j0k1l2z3x4"

def push_report(payload: dict):
    return {"org": "FinBank", "url": INTERNAL_URL, "tenant": TENANT}`,
        },
        env: {
          file: ".env.eu-prod",
          code: `# FinBank Core Ledger EU production config
AWS_ACCOUNT_ID=902104455667
DATABASE_URL=postgres://fin_app:EuPass2026!@db.finbank.internal:5432/core_ledger
S3_AUDIT_BUCKET=s3://finbank-ledger-audit-logs
ALERT_EMAIL=secops@finbank.io`,
        },
      },
    },
  };

  const state = {
    profileKey: "acme",
    sampleKey: "api",
    agent: "Claude Code",
    customAliases: [...PROFILES.acme.aliases],
    tokenMap: new Map(), // token -> original
    reverseMap: new Map(), // original.toLowerCase() -> token
    prefixCount: {},
    lastRawCode: null,
    lastMaskedCode: "",
    lastPatchedMasked: "",
    justMasked: false,
  };

  function rangesOverlap(s, e, list) {
    return list.some((r) => s < r.end && e > r.start);
  }

  function detectCodeItems(code) {
    if (!code) return [];
    const matches = [];
    const rules = [
      {
        prefix: "DB_URI",
        label: "DB URI",
        regex: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"'`]+/gi,
      },
      {
        prefix: "BUCKET",
        label: "Bucket",
        regex: /\b(?:s3|gs):\/\/[A-Za-z0-9._-]+(?:\/[^\s"'`]*)?/gi,
      },
      {
        prefix: "API_KEY",
        label: "API Secret",
        regex: /\b(?:sk-proj-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9_-]{12,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{16,})/g,
      },
      {
        prefix: "URL",
        label: "Internal URL",
        regex: /https?:\/\/[A-Za-z0-9.-]*\.(?:internal|corp|local|io|com|net)(?::\d+)?(?:\/[^\s"'`,;)]*)?/gi,
      },
      {
        prefix: "ORG_SCOPE",
        label: "Org Package",
        regex: /@[A-Za-z0-9_-]+\/[A-Za-z0-9._-]+/g,
      },
      {
        prefix: "EMAIL",
        label: "Email",
        regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
      },
      {
        prefix: "AWS_ACCT",
        label: "Cloud Acct ID",
        regex: /\b\d{12}\b/g,
      },
    ];

    for (const rule of rules) {
      let m;
      rule.regex.lastIndex = 0;
      while ((m = rule.regex.exec(code)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (!rangesOverlap(start, end, matches)) {
          matches.push({ start, end, text: m[0], prefix: rule.prefix, label: rule.label });
        }
      }
    }

    const aliases = [...state.customAliases]
      .map((a) => a.trim())
      .filter(Boolean)
      .sort((a, b) => b.length - a.length);

    for (const alias of aliases) {
      const escaped = escRegex(alias);
      const startsW = /^\w/.test(alias);
      const endsW = /\w$/.test(alias);
      const rx = new RegExp(`${startsW ? "\\b" : ""}${escaped}${endsW ? "\\b" : ""}`, "gi");
      let m;
      while ((m = rx.exec(code)) !== null) {
        const start = m.index;
        const end = start + m[0].length;
        if (!rangesOverlap(start, end, matches)) {
          matches.push({ start, end, text: m[0], prefix: "CLIENT", label: "Client Alias" });
        }
      }
    }

    matches.sort((a, b) => a.start - b.start);
    return matches;
  }

  function hasCodeTokens(code) {
    return /\[(?:DB_URI|BUCKET|API_KEY|URL|ORG_SCOPE|EMAIL|AWS_ACCT|CLIENT)_\d+\]/.test(code);
  }

  function allocate(item) {
    const key = item.text.toLowerCase();
    if (state.reverseMap.has(key)) return state.reverseMap.get(key);
    const idx = (state.prefixCount[item.prefix] || 0) + 1;
    state.prefixCount[item.prefix] = idx;
    const tok = `[${item.prefix}_${idx}]`;
    state.tokenMap.set(tok, item.text);
    state.reverseMap.set(key, tok);
    return tok;
  }

  function renderAliasTags() {
    if (state.customAliases.length === 0) {
      codeAliasTags.innerHTML = '<span style="font-size:11.5px;color:var(--gray-500)">No custom aliases added.</span>';
      return;
    }
    codeAliasTags.innerHTML = state.customAliases
      .map(
        (term, idx) =>
          `<span class="blocklist-tag">
            <span>${esc(term)}</span>
            <button type="button" class="tag-remove-btn" data-alias-idx="${idx}" aria-label="Remove ${esc(term)}">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
            </button>
          </span>`
      )
      .join("");

    codeAliasTags.querySelectorAll("[data-alias-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.customAliases.splice(Number(btn.dataset.aliasIdx), 1);
        renderAliasTags();
        scanCode();
      });
    });
  }

  function renderVault() {
    codeVaultCount.textContent = `${state.tokenMap.size} ${state.tokenMap.size === 1 ? "mapping" : "mappings"}`;
    if (state.tokenMap.size === 0) {
      codeVaultList.innerHTML =
        '<div class="vault-empty">Click <strong>Mask Code for AI Agent</strong> above to generate the reversible local mapping.</div>';
      return;
    }
    const rows = [];
    for (const [tok, orig] of state.tokenMap.entries()) {
      rows.push(
        `<div class="vault-row">
          <span class="vault-token">${esc(tok)}</span>
          <span class="vault-arrow">↔</span>
          <span class="vault-original" title="${esc(orig)}">${esc(orig)}</span>
        </div>`
      );
    }
    codeVaultList.innerHTML = rows.join("");
  }

  function highlightTokens(text, mode) {
    let out = esc(text);
    if (mode === "safe") {
      return out.replace(
        /(\[(?:DB_URI|BUCKET|API_KEY|URL|ORG_SCOPE|EMAIL|AWS_ACCT|CLIENT)_\d+\])/g,
        '<span class="code-tok-safe">$1</span>'
      );
    }
    for (const [tok, orig] of state.tokenMap.entries()) {
      out = out.split(esc(tok)).join(`<span class="code-tok-restored">${esc(orig)}</span>`);
    }
    return out;
  }

  function restorePlain(text) {
    let out = text;
    for (const [tok, orig] of state.tokenMap.entries()) {
      out = out.split(tok).join(orig);
    }
    return out;
  }

  function scanCode() {
    const code = devCodeInput.value;
    const items = detectCodeItems(code);
    codeEditorWrap.classList.remove("has-leak", "is-safe");

    if (items.length > 0) {
      state.justMasked = false;
      codeEditorWrap.classList.add("has-leak");
      const labels = [...new Set(items.map((x) => x.label))];
      codeDetectedCount.textContent = `${items.length} client ${items.length === 1 ? "leak" : "leaks"} detected`;
      codeStatusBar.className = "code-status-bar warn";
      codeStatusText.textContent = `⚠️ ${items.length} client-project ${items.length === 1 ? "identifier" : "identifiers"} found (${labels.join(", ")})`;
      codeStatusActions.innerHTML = `<button type="button" class="btn-mask-now" id="maskDevCodeBtn">Mask Code for AI Agent</button>`;
      document.getElementById("maskDevCodeBtn").addEventListener("click", handleMaskCode);
      return;
    }

    if (state.justMasked || hasCodeTokens(code)) {
      codeEditorWrap.classList.add("is-safe");
      codeDetectedCount.textContent = "0 client leaks remaining";
      codeStatusBar.className = "code-status-bar safe";
      codeStatusText.textContent = `✅ Safe for ${state.agent} — client code masked with reversible tokens.`;
      codeStatusActions.innerHTML = `
        <button type="button" class="btn-send-safe" id="previewAgentPatchBtn">Send to ${esc(state.agent)} &amp; Restore Patch →</button>
        ${state.lastRawCode ? '<button type="button" class="btn-undo-mask" id="undoCodeMaskBtn">Undo</button>' : ""}
      `;
      document.getElementById("previewAgentPatchBtn").addEventListener("click", showAgentPatch);
      const undoBtn = document.getElementById("undoCodeMaskBtn");
      if (undoBtn) {
        undoBtn.addEventListener("click", () => {
          devCodeInput.value = state.lastRawCode;
          state.lastRawCode = null;
          state.justMasked = false;
          codeRoundtripWrap.style.display = "none";
          scanCode();
        });
      }
      return;
    }

    codeDetectedCount.textContent = "No client leaks detected";
    codeStatusBar.className = "code-status-bar";
    codeStatusText.textContent = "Paste client source code or load a sample above to test masking.";
    codeStatusActions.innerHTML = "";
  }

  function handleMaskCode() {
    const raw = devCodeInput.value;
    const items = detectCodeItems(raw);
    if (items.length === 0) return;

    state.lastRawCode = raw;
    const reps = items.map((item) => ({ ...item, tok: allocate(item) }));
    let masked = raw;
    for (let i = reps.length - 1; i >= 0; i--) {
      masked = masked.slice(0, reps[i].start) + reps[i].tok + masked.slice(reps[i].end);
    }

    devCodeInput.value = masked;
    state.lastMaskedCode = masked;
    state.justMasked = true;
    renderVault();
    scanCode();

    window.dispatchEvent(
      new CustomEvent("zlas:otel", {
        detail: {
          span: "claude_code.code_mask.applied",
          action: "MASKED",
          detail: `agent="${state.agent}" profile=${state.profileKey} items=${items.length}`,
          cls: "allowed",
        },
      })
    );

    notify(`Masked ${items.length} client code identifiers locally for ${state.agent}.`);
  }

  function showAgentPatch() {
    const masked = devCodeInput.value.trim();
    if (!masked) return;
    const patchNote = state.sampleKey === "env"
      ? `# [${state.agent} Patched Output — Verified safe defaults]\n`
      : state.sampleKey === "sdk"
      ? `# [${state.agent} Patched Output — Added retry & signature check]\n`
      : `// [${state.agent} Patched Output — Added timeout & typed config]\n`;

    const patchedMasked = `${patchNote}${masked}${
      state.sampleKey === "api" ? `\n// Retry policy added safely without exposing real credentials\n` : ""
    }`;
    state.lastPatchedMasked = patchedMasked;

    codeAgentPaneTitle.textContent = `What ${state.agent} Sees & Returns`;
    codeAgentPanePre.innerHTML = highlightTokens(patchedMasked, "safe");
    codeLocalPanePre.innerHTML = highlightTokens(patchedMasked, "restored");
    codeRoundtripWrap.style.display = "block";
    notify(`${state.agent} patch restored locally in your IDE preview.`);
  }

  function loadCodeSample(sampleKey) {
    state.sampleKey = sampleKey;
    const sample = PROFILES[state.profileKey].samples[sampleKey];
    codeFileName.textContent = sample.file;
    devCodeInput.value = sample.code;
    state.lastRawCode = null;
    state.justMasked = false;
    codeRoundtripWrap.style.display = "none";
    document.querySelectorAll("[data-code-sample]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.codeSample === sampleKey);
    });
    scanCode();
  }

  clientProfileSelect.addEventListener("change", () => {
    state.profileKey = clientProfileSelect.value;
    state.customAliases = [...PROFILES[state.profileKey].aliases];
    state.tokenMap.clear();
    state.reverseMap.clear();
    state.prefixCount = {};
    renderAliasTags();
    renderVault();
    loadCodeSample(state.sampleKey);
    notify(`Switched client profile to ${PROFILES[state.profileKey].name}.`);
  });

  devAgentSelect.addEventListener("change", () => {
    state.agent = devAgentSelect.value;
    scanCode();
    if (codeRoundtripWrap.style.display === "block") {
      codeAgentPaneTitle.textContent = `What ${state.agent} Sees & Returns`;
    }
  });

  codeAliasForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const term = codeAliasInput.value.trim();
    if (!term) return;
    if (state.customAliases.some((a) => a.toLowerCase() === term.toLowerCase())) {
      notify(`"${term}" is already in this client profile.`);
      codeAliasInput.value = "";
      return;
    }
    state.customAliases.push(term);
    codeAliasInput.value = "";
    renderAliasTags();
    scanCode();
    notify(`Added client alias "${term}".`);
  });

  document.querySelectorAll("[data-code-sample]").forEach((btn) => {
    btn.addEventListener("click", () => loadCodeSample(btn.dataset.codeSample));
  });

  devCodeInput.addEventListener("input", () => {
    if (state.justMasked) state.justMasked = false;
    scanCode();
  });

  copyMaskedCodeBtn.addEventListener("click", () => {
    if (navigator.clipboard) navigator.clipboard.writeText(state.lastMaskedCode || devCodeInput.value).catch(() => {});
    notify("Copied masked client code (0 client leaks).");
  });

  copyRestoredCodeBtn.addEventListener("click", () => {
    const plain = restorePlain(state.lastPatchedMasked || devCodeInput.value);
    if (navigator.clipboard) navigator.clipboard.writeText(plain).catch(() => {});
    notify("Copied restored patch with real client identifiers.");
  });

  // Initial render
  renderAliasTags();
  renderVault();
  loadCodeSample("api");
})();
